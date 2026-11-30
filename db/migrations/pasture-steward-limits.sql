-- Independent of resident identity; no user or password data.
CREATE TABLE IF NOT EXISTS public.pasture_steward_limits (
 operator_id text PRIMARY KEY,
 attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 5),
 window_started_at timestamptz NOT NULL
);
