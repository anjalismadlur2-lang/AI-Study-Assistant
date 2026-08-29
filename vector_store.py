import os
import numpy as np
import faiss
import requests

OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://localhost:11434")
OLLAMA_EMBED_MODEL = os.environ.get(
    "OLLAMA_EMBED_MODEL",
    "nomic-embed-text"
)


def get_embedding(text: str) -> list:
    """Request a single embedding vector from Ollama."""

    url = f"{OLLAMA_HOST}/api/embeddings"

    payload = {
        "model": OLLAMA_EMBED_MODEL,
        "prompt": text
    }

    try:
        response = requests.post(
            url,
            json=payload,
            timeout=120
        )

        response.raise_for_status()

    except requests.exceptions.ConnectionError as exc:
        raise RuntimeError(
            "Could not connect to Ollama. "
            f"Run: ollama pull {OLLAMA_EMBED_MODEL}"
        ) from exc

    except requests.exceptions.HTTPError as exc:
        raise RuntimeError(
            f"Ollama embedding error: {exc}"
        ) from exc

    data = response.json()

    embedding = data.get("embedding")

    if not embedding:
        raise RuntimeError(
            "Ollama did not return an embedding vector."
        )

    return embedding


class VectorStore:

    def __init__(self):

        self.index = None
        self.dimension = None
        self.chunks = []
        self.metadatas = []


    def is_empty(self) -> bool:

        return (
            self.index is None
            or self.index.ntotal == 0
        )


    def add_texts(self, texts: list, metadatas: list):

        vectors = []

        for text in texts:
            embedding = get_embedding(text)
            vectors.append(embedding)

        vectors_np = np.array(
            vectors,
            dtype="float32"
        )

        if self.index is None:

            self.dimension = vectors_np.shape[1]

            self.index = faiss.IndexFlatL2(
                self.dimension
            )

        self.index.add(vectors_np)

        self.chunks.extend(texts)

        self.metadatas.extend(metadatas)


    def similarity_search(
        self,
        query: str,
        k: int = 4
    ):

        if self.is_empty():
            return []

        query_vec = np.array(
            [get_embedding(query)],
            dtype="float32"
        )

        k = min(k, self.index.ntotal)

        distances, indices = self.index.search(
            query_vec,
            k
        )

        results = []

        for dist, idx in zip(
            distances[0],
            indices[0]
        ):

            if idx == -1:
                continue

            results.append({
                "text": self.chunks[idx],
                "metadata": self.metadatas[idx],
                "distance": float(dist)
            })

        return results


    def get_all_text(
        self,
        max_chars: int = 6000
    ) -> str:

        joined = "\n\n".join(self.chunks)

        return joined[:max_chars]


    def clear(self):

        self.index = None
        self.dimension = None
        self.chunks = []
        self.metadatas = []


store = VectorStore()