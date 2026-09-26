# E-Barangay

A web-based barangay management and community service system. Verified residents can request barangay documents (Certificate of Residency, Barangay Clearance, Certificate of Indigency) and track them online; barangay staff review requests, generate certificates, and publish announcements.

Built for CCSFEN1L (Introduction to Software Engineering), National University.

## Team — DevCore

| Name | Role |
|---|---|
| Jasmin Lorino | Project Manager / Backend Developer |
| Queen Maegan Pedido | Requirements & Business Analyst |
| Denise Nikolai Reyes | Documentation Lead / Frontend Developer |
| Eunice Raven Rotao | UI/UX Designer / Frontend Developer |
| Hans Curt Austin Santos | Backend Developer / QA-Testing Engineer |

## Tech Stack

- **Frontend:** React (via Vite)
- **Backend + Database:** Supabase (Postgres, Auth, Storage), with Row-Level Security and database-level triggers enforcing key business rules
- **Linter:** Oxlint
- **Version Control:** Git + GitHub

## Getting Started

1. Clone the repo and install dependencies:
   ```
   git clone <repo-url>
   cd e-barangay
   npm install
   ```
2. Create a `.env` file in the project root (get the values from Jasmin — never commit this file, it's already covered by `.gitignore`):
   ```
   VITE_SUPABASE_URL=your-project-url
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```
3. Run the dev server:
   ```
   npm run dev
   ```

## Database

The schema (`profiles`, `document_types`, `document_requests`, `proofs`, `certificates`, `announcements`, `audit_log`) lives in Supabase, not in this repo directly. Row-Level Security restricts each table to the roles that should access it, and database triggers enforce rules like minimum residency period and certificate validity. Full schema SQL and test evidence are tracked in the team's Notion Hub.

## Project Structure
```
src/
├── main.jsx
├── App.jsx
├── supabaseClient.js   → Supabase connection/config
├── components/         → reusable UI pieces
├── pages/               → one component per screen
└── styles/               → CSS files
```

## Branching

- `main` — always stable, demo-ready
- `feature/short-description` — one branch per feature, merged via Pull Request

## Documentation

Full requirements, diagrams, and project tracking are maintained in the team's Notion Hub and Google Drive.