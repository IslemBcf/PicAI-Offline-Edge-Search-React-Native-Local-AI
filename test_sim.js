const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
);

async function test() {
  const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  const EMBEDDING_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent?key=${GEMINI_API_KEY}`;

  async function getEmbedding(text) {
    const res = await fetch(EMBEDDING_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'models/gemini-embedding-2',
        content: { parts: [{ text }] },
        outputDimensionality: 768
      })
    });
    const data = await res.json();
    return data.embedding.values;
  }

  // Use a mock user ID if needed, or query all
  const queries = ['car', 'cat', 'task: search result | query: car', 'task: search result | query: cat'];
  
  for (const q of queries) {
    const emb = await getEmbedding(q);
    const { data, error } = await supabase.rpc('match_photos', {
      query_embedding: emb,
      match_threshold: 0.0,
      match_count: 3,
      p_user_id: '00000000-0000-0000-0000-000000000000'
    });
    console.log('Query:', q);
    if (data && data.length > 0) {
      console.log('  Top score:', data[0].similarity);
    } else {
      console.log('  No data or error', error);
    }
  }
}
test();
