ALTER TABLE email_drafts
  ADD COLUMN follow_up_subject VARCHAR(500),
  ADD COLUMN follow_up_body TEXT,
  ADD COLUMN follow_up_opened_at TIMESTAMPTZ,
  ADD COLUMN follow_up_sent_at TIMESTAMPTZ,
  ADD COLUMN follow_up_skipped_at TIMESTAMPTZ;

CREATE INDEX email_drafts_follow_up_due_idx
  ON email_drafts (sent_at)
  WHERE status = 'Sent'
    AND follow_up_sent_at IS NULL
    AND follow_up_skipped_at IS NULL;
