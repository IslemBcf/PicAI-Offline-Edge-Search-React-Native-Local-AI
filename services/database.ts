import { supabase, Profile, SearchHistory } from './supabase';

/**
 * Fetch the user's current search limits and tier.
 */
export async function getUserProfile(): Promise<Profile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error) {
    console.error('Error fetching user profile:', error.message);
    return null;
  }

  return data as Profile;
}

/**
 * Deduct 1 search credit securely from the profile table.
 */
export async function deductSearchCredit(): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const profile = await getUserProfile();
  if (!profile || profile.remaining_searches <= 0) return false;

  const { error } = await supabase
    .from('profiles')
    .update({ 
      remaining_searches: profile.remaining_searches - 1,
      updated_at: new Date().toISOString()
    })
    .eq('id', user.id);

  if (error) {
    console.error('Error deducting search credit:', error.message);
    return false;
  }

  return true;
}

/**
 * Insert a new query string into the 'search_history' table.
 */
export async function addSearchHistory(queryText: string): Promise<SearchHistory | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('search_history')
    .insert([
      {
        user_id: user.id,
        query_text: queryText,
      }
    ])
    .select()
    .single();

  if (error) {
    console.error('Error adding search history:', error.message);
    return null;
  }

  return data as SearchHistory;
}

/**
 * Fetch the user's entire past search history ordered by newest first.
 */
export async function getSearchHistory(): Promise<SearchHistory[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from('search_history')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching search history:', error.message);
    return [];
  }

  return data as SearchHistory[];
}
