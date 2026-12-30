from fastapi.testclient import TestClient
from main import app, chunks_for_pages

def test_health():
    response=TestClient(app).get("/health")
    assert response.status_code==200 and response.json()=={"status":"ok"}
def test_chunk_pages_and_overlap():
    pages=[(1,"a"*1000),(2,"b"*1000)]
    chunks=chunks_for_pages(pages,size=500,overlap=50)
    assert len(chunks)>2
    assert chunks[0]["page_start"]==1
    assert any(c["page_end"]==2 for c in chunks)
    assert all(c["content"] for c in chunks)
