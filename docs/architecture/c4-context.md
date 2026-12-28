# System context

```mermaid
C4Context
  title FESM system context
  Person(reader, "Reader", "Explores news and online conversations")
  Person(operator, "Operator", "Runs FESM and checks source health")
  System(fesm, "FESM", "Collects and visualizes public news and posts")
  System_Ext(sources, "Publishers and public platforms", "News feeds, post APIs and original coverage")
  System_Ext(modelRegistry, "Hugging Face Hub", "Distributes the local embedding model")
  Rel(reader, fesm, "Explores coverage and its history", "Browser")
  Rel(operator, fesm, "Runs collection and monitors freshness", "Browser and CLI")
  Rel(fesm, sources, "Fetches feeds and public metadata", "HTTPS")
  Rel(reader, sources, "Opens original coverage", "HTTPS")
  Rel(fesm, modelRegistry, "Downloads the model when needed", "HTTPS")
```

FESM groups related posts, locates news where there is evidence, and presents recent coverage alongside saved historical snapshots. Headline embeddings are computed on the host. The model download is separate from inference.

Source boundaries are implemented in [`feeds.ts`](../../server/feeds.ts), [`regional.ts`](../../server/regional.ts), [`places.ts`](../../server/places.ts) and [`embeddings.ts`](../../server/embeddings.ts).
