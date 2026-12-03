-- Public listings are paged newest first by published_at, so a published listing
-- must have one. Unpublishing keeps the date; publishing again sets a new one.
ALTER TABLE listings
  ADD CONSTRAINT listings_published_has_date
    CHECK (status <> 'PUBLISHED' OR published_at IS NOT NULL);

-- The public list: published listings, newest first, with the id as tie-breaker.
CREATE INDEX listings_published_newest_idx
  ON listings (published_at DESC, id DESC)
  WHERE status = 'PUBLISHED';
