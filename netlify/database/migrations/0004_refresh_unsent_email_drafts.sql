UPDATE email_drafts AS draft
SET
  body = CONCAT(
    'Hi ',
    COALESCE(
      NULLIF(BTRIM(lead.first_name), ''),
      NULLIF(SPLIT_PART(BTRIM(lead.full_name), ' ', 1), ''),
      'there'
    ),
    E',\n\n',
    'My name is Rachit Soni, and I’m currently pursuing a B.Tech in Computer Science Engineering (Cyber Security) at Manipal University Jaipur. Recently, I completed an Information Security internship at LG Electronics. I’m passionate about solving complex data structure problems and building cybersecurity and networking projects.',
    E'\n\n',
    'I came across your work as ',
    COALESCE(NULLIF(BTRIM(lead.job_title), ''), 'your role'),
    ' at ',
    COALESCE(NULLIF(BTRIM(lead.company_name), ''), 'your company'),
    ' and wanted to reach out. I have been building software projects with a focus on reliable systems and practical security, and I wanted to ask whether your team considers interns or project contributors.',
    E'\n\n',
    'If there is a suitable person or process I should contact, I would really appreciate your guidance. I would be happy to share a concise resume and a few relevant projects.',
    E'\n\n',
    'Kind regards,',
    E'\n',
    'Rachit Soni',
    E'\n',
    'B.Tech CSE (Cyber Security)',
    E'\n',
    'Manipal University Jaipur',
    E'\n',
    'Email: rachitsoni.work@gmail.com',
    E'\n',
    'Phone: +91-8130637002',
    E'\n',
    'LinkedIn: https://www.linkedin.com/in/rachit-soni-062907164/'
  ),
  updated_at = NOW()
FROM lead_contacts AS lead
WHERE draft.lead_id = lead.id
  AND draft.status IN ('Ready', 'Opened')
  AND draft.sent_at IS NULL;
