-- Enable the pgvector extension to work with embedding vectors
CREATE EXTENSION IF NOT EXISTS vector;

-- Create the photo_embeddings table
CREATE TABLE IF NOT EXISTS photo_embeddings (
  id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  user_id uuid NOT NULL,
  local_asset_id text NOT NULL,
  embedding vector(768) NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(user_id, local_asset_id)
);

-- Create an HNSW index to speed up vector similarity searches (cosine distance)
CREATE INDEX IF NOT EXISTS photo_embeddings_embedding_idx 
ON photo_embeddings USING hnsw (embedding vector_cosine_ops);

-- Create the match_photos RPC function
CREATE OR REPLACE FUNCTION match_photos(
  query_embedding vector(768),
  match_threshold float,
  match_count int,
  p_user_id uuid
)
RETURNS TABLE (
  local_asset_id text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    pe.local_asset_id,
    1 - (pe.embedding <=> query_embedding) AS similarity
  FROM photo_embeddings pe
  WHERE pe.user_id = p_user_id
    AND 1 - (pe.embedding <=> query_embedding) > match_threshold
  ORDER BY pe.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
