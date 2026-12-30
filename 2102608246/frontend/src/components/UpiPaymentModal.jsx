import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, ExternalLink, Smartphone } from 'lucide-react';
import Modal from './Modal';
import { formatCurrency } from '../lib/format';

export default function UpiPaymentModal({
  open,
  onClose,
  transfer,
  groupName = 'Slate Settlement',
  onRecordPayment,
}) {
  const savedUpiId = transfer?.to_user?.upi_id || '';
  const [upiId, setUpiId] = useState(savedUpiId);
  const [copiedField, setCopiedField] = useState('');

  useEffect(() => {
    if (open) {
      setUpiId(transfer?.to_user?.upi_id || '');
      setCopiedField('');
    }
  }, [open, transfer]);

  const payeeName = transfer?.to_user?.full_name || 'Friend';
  const amount = transfer?.amount ? Number(transfer.amount).toFixed(2) : '0.00';
  const cleanUpi = upiId.trim().toLowerCase();
  const isValidUpi = /^[a-z0-9._-]{2,64}@[a-z0-9]{2,64}$/.test(cleanUpi);

  const upiLink = useMemo(() => {
    if (!isValidUpi) return '';
    const params = new URLSearchParams({
      pa: cleanUpi,
      pn: payeeName.slice(0, 50),
      am: amount,
      cu: 'INR',
      tn: `${groupName} via Slate`.slice(0, 60),
    });
    return `upi://pay?${params.toString().replace(/\+/g, '%20')}`;
  }, [isValidUpi, cleanUpi, payeeName, amount, groupName]);

  const copyText = async (value, field) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!transfer) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pay via UPI"
      subtitle={`${transfer.from_user?.full_name || 'You'} → ${payeeName}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        {/* Amount header */}
        <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-3 text-center dark:border-[#2A2A2F] dark:bg-[#111113]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Exact settlement amount
          </p>
          <p className="tabular-nums mt-1 text-2xl font-semibold tracking-[-0.02em] text-[#111111] dark:text-white">
            {formatCurrency(amount, 'INR')}
          </p>
        </div>

        {/* UPI ID field */}
        <div>
          <label className="slate-label">
            Recipient UPI ID {savedUpiId ? '(saved)' : '(not saved yet — enter manually)'}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              className="slate-input flex-1"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okaxis or 9876543210@ybl"
            />
            {isValidUpi && (
              <button
                type="button"
                onClick={() => copyText(cleanUpi, 'upi')}
                className="btn-secondary shrink-0 px-3 py-2 text-xs"
                title="Copy UPI ID"
              >
                {copiedField === 'upi' ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
          {!savedUpiId && (
            <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              Tip: {payeeName} can save their UPI ID in <strong>Settings</strong> so it fills in automatically next time.
            </p>
          )}
        </div>

        {/* QR Code */}
        {isValidUpi ? (
          <div className="flex flex-col items-center rounded-xl border border-[#E5E5E2] bg-white p-5 dark:border-[#2A2A2F]">
            <QRCodeSVG
              value={upiLink}
              size={188}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#111111"
              includeMargin={false}
            />
            <p className="mt-3 text-center text-xs text-neutral-600">
              Scan with <strong>Google Pay, PhonePe, Paytm</strong> or any UPI app
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#DCDCD8] px-4 py-8 text-center text-xs text-neutral-500 dark:border-[#323237] dark:text-neutral-400">
            Enter a valid UPI ID (e.g. <code>name@okaxis</code>) to generate a scannable QR code.
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2 pt-1">
          {isValidUpi && (
            <a href={upiLink} className="btn-primary w-full py-2.5 text-sm">
              <Smartphone className="h-4 w-4" />
              Open in UPI App
              <ExternalLink className="h-3.5 w-3.5 opacity-70" />
            </a>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(amount, 'amt')}
              className="btn-secondary flex-1 py-2 text-xs"
            >
              {copiedField === 'amt' ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedField === 'amt' ? 'Amount copied' : 'Copy amount'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onRecordPayment?.(transfer, 'UPI');
              }}
              className="btn-secondary flex-1 py-2 text-xs"
            >
              Mark as Paid
            </button>
          </div>
        </div>

        <p className="text-center text-[11px] text-neutral-400">
          Payments happen directly in your UPI app. Tap <strong>Mark as Paid</strong> afterward to update group balances.
        </p>
      </div>
    </Modal>
  );
}
