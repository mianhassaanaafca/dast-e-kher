-- Only people who are signed in can read posts and names. Before this, visitors could browse.
revoke select on public.profiles, public.items, public.needs from anon;
revoke execute on function public.is_blocked(uuid), public.distance_km(float8, float8, float8, float8),
  public.nearby_items(float8, float8, float8, text, text, boolean), public.nearby_needs(float8, float8, float8, text)
  from anon;
