window.OUTREACH_CONFIG = {
  // FastAPI serves the dashboard and API together on port 8000. Netlify uses
  // the same-origin serverless API mounted at /api.
  apiBaseUrl: window.location.port === "8000" ? "" : "/api",
};
