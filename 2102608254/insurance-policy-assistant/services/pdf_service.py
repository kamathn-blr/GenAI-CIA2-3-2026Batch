"""Bounded, isolated PDF validation and page-aware text extraction."""
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys
from threading import BoundedSemaphore

MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_PAGES = 300
MAX_TEXT_CHARS = 2_000_000


def _bounded_env_int(name, default, minimum, maximum):
    try:
        value = int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default
    return max(minimum, min(value, maximum))


PARSE_TIMEOUT_SECONDS = _bounded_env_int(
    "POLICY_ATLAS_PDF_PARSE_TIMEOUT_SECONDS", 20, 1, 120)
PARSER_MEMORY_LIMIT_BYTES = _bounded_env_int(
    "POLICY_ATLAS_PDF_MEMORY_LIMIT_BYTES", 512 * 1024 * 1024,
    64 * 1024 * 1024, 2 * 1024 * 1024 * 1024)
MAX_CONCURRENT_PARSERS = _bounded_env_int(
    "POLICY_ATLAS_PDF_MAX_CONCURRENT", 2, 1, 8)
_parser_slots = BoundedSemaphore(MAX_CONCURRENT_PARSERS)


class PDFError(Exception):
    def __init__(self, message, status=400, retry_after=None):
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


def _child_environment():
    """Keep runtime variables needed by Python while withholding app secrets."""
    keys = ("PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "SYSTEMDRIVE", "TEMP", "TMP")
    return {key: os.environ[key] for key in keys if key in os.environ}


def _job_object_for_process(process, memory_limit):
    """Assign a Windows parser process to a memory-limited Job Object."""
    import ctypes
    from ctypes import wintypes

    class BasicLimits(ctypes.Structure):
        _fields_ = [
            ("PerProcessUserTimeLimit", ctypes.c_longlong),
            ("PerJobUserTimeLimit", ctypes.c_longlong),
            ("LimitFlags", wintypes.DWORD),
            ("MinimumWorkingSetSize", ctypes.c_size_t),
            ("MaximumWorkingSetSize", ctypes.c_size_t),
            ("ActiveProcessLimit", wintypes.DWORD),
            ("Affinity", ctypes.c_size_t),
            ("PriorityClass", wintypes.DWORD),
            ("SchedulingClass", wintypes.DWORD),
        ]

    class IoCounters(ctypes.Structure):
        _fields_ = [(name, ctypes.c_ulonglong) for name in (
            "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
            "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]

    class ExtendedLimits(ctypes.Structure):
        _fields_ = [
            ("BasicLimitInformation", BasicLimits),
            ("IoInfo", IoCounters),
            ("ProcessMemoryLimit", ctypes.c_size_t),
            ("JobMemoryLimit", ctypes.c_size_t),
            ("PeakProcessMemoryUsed", ctypes.c_size_t),
            ("PeakJobMemoryUsed", ctypes.c_size_t),
        ]

    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateJobObjectW.restype = wintypes.HANDLE
    kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.SetInformationJobObject.argtypes = [
        wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    kernel.SetInformationJobObject.restype = wintypes.BOOL
    kernel.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    kernel.AssignProcessToJobObject.restype = wintypes.BOOL
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel.CloseHandle.restype = wintypes.BOOL

    job = kernel.CreateJobObjectW(None, None)
    if not job:
        raise OSError(ctypes.get_last_error(), "Could not create PDF parser job")
    process_handle = None
    try:
        limits = ExtendedLimits()
        # PROCESS_MEMORY and KILL_ON_JOB_CLOSE. The latter prevents an orphan
        # parser if the parent exits while parsing.
        limits.BasicLimitInformation.LimitFlags = 0x00000100 | 0x00002000
        limits.ProcessMemoryLimit = memory_limit
        if not kernel.SetInformationJobObject(
                job, 9, ctypes.byref(limits), ctypes.sizeof(limits)):
            raise OSError(ctypes.get_last_error(), "Could not set PDF parser memory limit")
        process_handle = kernel.OpenProcess(0x0100 | 0x0001, False, process.pid)
        if not process_handle:
            raise OSError(ctypes.get_last_error(), "Could not open PDF parser process")
        if not kernel.AssignProcessToJobObject(job, process_handle):
            raise OSError(ctypes.get_last_error(), "Could not assign PDF parser memory limit")
        return kernel, job, process_handle
    except Exception:
        if process_handle:
            kernel.CloseHandle(process_handle)
        kernel.CloseHandle(job)
        raise


def _close_job(job_handles):
    if job_handles:
        kernel, job, process_handle = job_handles
        kernel.CloseHandle(process_handle)
        kernel.CloseHandle(job)


def _posix_resource_limits(memory_limit):
    """Apply address-space and CPU ceilings before the parser starts on Unix."""
    import resource

    resource.setrlimit(resource.RLIMIT_AS, (memory_limit, memory_limit))
    cpu_seconds = max(2, PARSE_TIMEOUT_SECONDS - 2)
    resource.setrlimit(resource.RLIMIT_CPU, (cpu_seconds, cpu_seconds + 1))


def _run_parser(raw, filename):
    worker = Path(__file__).with_name("pdf_worker.py")
    metadata = json.dumps({"filename": filename}, ensure_ascii=False).encode("utf-8")
    payload = metadata + b"\n" + raw
    kwargs = {}
    if os.name == "posix":
        kwargs["preexec_fn"] = lambda: _posix_resource_limits(PARSER_MEMORY_LIMIT_BYTES)
    try:
        process = subprocess.Popen(
            [sys.executable, "-I", str(worker)], stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            close_fds=True, env=_child_environment(), **kwargs)
    except (OSError, ValueError, subprocess.SubprocessError):
        raise PDFError("Safe PDF processing could not be started.", 503) from None

    job_handles = None
    try:
        if os.name == "nt":
            try:
                job_handles = _job_object_for_process(process, PARSER_MEMORY_LIMIT_BYTES)
            except (OSError, AttributeError):
                process.kill()
                process.communicate()
                raise PDFError(
                    "Windows could not enforce the PDF parser memory limit. "
                    "Close restricted process managers and retry.", 503) from None
        try:
            output, _ = process.communicate(payload, timeout=PARSE_TIMEOUT_SECONDS)
        except subprocess.TimeoutExpired:
            process.kill()
            process.communicate()
            raise PDFError("PDF processing exceeded the time limit.", 422) from None
        if process.returncode != 0 or len(output) > MAX_TEXT_CHARS * 5 + 128 * 1024:
            raise PDFError("The PDF is corrupted or could not be read.", 422)
        try:
            result = json.loads(output.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise PDFError("The PDF is corrupted or could not be read.", 422) from None
        if not isinstance(result, dict) or type(result.get("ok")) is not bool:
            raise PDFError("The PDF is corrupted or could not be read.", 422)
        if not result["ok"]:
            status = result.get("status")
            if type(status) is not int or status not in (400, 413, 422):
                status = 422
            message = result.get("message")
            if not isinstance(message, str) or len(message) > 300:
                message = "The PDF is corrupted or could not be read."
            raise PDFError(message, status)
        document = result.get("document")
        if (not isinstance(document, dict) or
                not isinstance(document.get("pages"), list) or
                len(document["pages"]) > MAX_PAGES or
                type(document.get("character_count")) is not int or
                document["character_count"] > MAX_TEXT_CHARS):
            raise PDFError("The PDF parser returned invalid bounded output.", 422)
        return document
    finally:
        _close_job(job_handles)


def extract_pdf(stream, filename):
    if not filename or not filename.lower().endswith(".pdf"):
        raise PDFError("Choose a file with a .pdf extension.")
    if not _parser_slots.acquire(blocking=False):
        raise PDFError("PDF processing is busy. Try again shortly.", 503, retry_after=5)
    try:
        raw = stream.read(MAX_PDF_BYTES + 1)
        if len(raw) > MAX_PDF_BYTES:
            raise PDFError("PDF exceeds the 10 MB limit.", 413)
        if not raw or not raw.startswith(b"%PDF-"):
            raise PDFError("The file is empty or does not have a valid PDF header.")
        return _run_parser(raw, filename)
    finally:
        _parser_slots.release()
