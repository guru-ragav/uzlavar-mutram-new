# Uzhavar Mutram — Farmer Procurement & Smart Storage System

Production-ready Node.js + Express + SQLite backend connected to the responsive web frontend.

---

## 🚀 Quick Start (Portable Setup)

### 1. Requirements
- Node.js (v18.0 or higher recommended)
- npm (comes bundled with Node.js)

### 2. Environment Setup
Copy `.env.example` to `.env`:

**PowerShell:**
```powershell
Copy-Item .env.example .env
```

**Bash:**
```bash
cp .env.example .env
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Start the Server
```bash
npm start
```
*The SQLite database (`server/db/uzhavar.sqlite`) and demo seed accounts are initialized automatically on first startup.*

### 5. Access the Web Portal
- Web Application: `http://localhost:4000`
- Health Endpoint: `http://localhost:4000/api/health`

---

## 🌟 Extended Features & Architecture

### 1. 🚛 Logistics & Transport Management
- **Database Schema**: `logistics_requests` and `transporters` tables.
- **Real-Time Progress Tracker**: 4-step state machine (`REQUESTED` ➔ `ASSIGNED` ➔ `IN_TRANSIT` ➔ `DELIVERED`).
- **WebSockets**: Pure Node.js WebSocket engine (`server/websocket.js`) broadcasting real-time updates to connected clients with automatic 10-second HTTP polling fallback.
- **Officer Dispatch Portal**: Officers can assign certified transport partners (e.g. TN Agri-Logistics Co, Kovai Rural Transport) and update shipment stages live.

### 2. 🏛️ Government Schemes Information Portal
- **Database Schema**: `govt_schemes` table (now includes `end_date`, `end_date_note`, `source_url` and `source_status`).
- **Internet-sourced catalog**: `server/data/schemeSources.json` holds 12 schemes gathered from official Indian government portals/announcements (PM-KISAN, PMFBY, KCC, Soil Health Card, e-NAM, PM-KUSUM, SMAM, RKVY, Tamil Nadu drip subsidy, Telangana Rythu Bharosa, Odisha CM Kisan and the Agriculture Infrastructure Fund), with published end dates where available (e.g. PM-KISAN 31-03-2031, PMFBY Rabi cut-off 31-12-2026, AIF 31-03-2033).
- **Live refresh code**: `server/services/schemeRefresh.js` fetches each source page at server startup and every `SCHEME_REFRESH_INTERVAL_HOURS` (default 12). When a deadline is published near "last date / cut-off / valid up to" wording it is auto-detected and stored; unreachable sites fall back to the verified snapshot. Officers can force a refresh with `POST /api/schemes/refresh` or the ↻ Refresh button in the Govt. Schemes tab.
- **Four user filters**: All Schemes / Income Support / Insurance / Credit-KCC (`?category=` on `GET /api/schemes`). Each card shows the end date with "closing soon / closed / ongoing" status and the internet source.
- **Offline fallback**: `scheme-snapshot.js` is bundled so the directory still shows schemes and end dates if the backend is not running. Regenerate it with `node scripts/buildSchemeSnapshot.js`.
- **Officer Portal**: Role-restricted endpoint (`POST /api/schemes`) allowing agricultural officers to publish state/central schemes with eligibility and an optional end date.

### 3. 📸 Real High-Quality Crop Photography
- **Stock API Integration**: Automated fetch script (`scripts/fetchCropImages.js`) supporting Unsplash and Pexels stock APIs.
- **Data Catalog**: Sourced high-resolution photography URLs in `data.js` for Paddy, Turmeric, Sugarcane, Cotton, Maize, Groundnut, Tapioca, Banana, Tomato, and Black Gram.
- **Attribution & Fallback**: Photographer name and license links embedded in client views, with SVG vector fallback asset at `public/images/crops/placeholder-crop.svg` for offline/error handling.

### 4. 🪪 Digital Farmer ID (AgriStack-Style) Verification
- **Verification Adapter**: Pluggable adapter service (`server/services/agristackVerification.js`) supporting state-wide registry verification (`AGRI-TN-xxxx-xxxx`) with Aadhaar last-4 checksum matching.
- **Access Gate Middleware**: `requireAgriStackVerified` middleware gating procurement slot bookings, storage allocations, and transport requests until verification is complete.
- **Officer Queue**: Agricultural officers can review pending farmer registries and manually verify or reject credentials.

---

## 🔑 Demo Accounts (Pre-configured in SQLite)

| Role | Credential / Email | Password | Access & Features |
| :--- | :--- | :--- | :--- |
| **🌾 Farmer** | `farmer@demo.com` | `Farmer@123` | Digital ID Verification, Slot Booking, Logistics Booking, Govt Schemes |
| **🛡️ Officer** | `officer@demo.com` | `Officer@123` | Dispatch Controller, AgriStack Queue Review, Quality Testing, Scheme Publishing |
| **🛒 Buyer** | `buyer@demo.com` | `Buyer@123` | Wholesale Bidding, Spot Auctions |
| **🖥️ Kiosk** | `kiosk@demo.com` | `Kiosk@123` | Public Mandi Live Display Board |

*(Mobile Login for Farmer: `+91 98765 43210` with password `Farmer@123`)*

---

## 🧪 Automated Testing

Run the full module test suite to verify AgriStack gating, logistics lifecycle, government schemes permissions, and server persistence:

```bash
node test-suite.js
```

Run baseline registration & authorization tests:
```bash
node test-runner.js
```

---

## 🛠️ Technology Stack
- **Frontend**: Vanilla HTML5, CSS3 (Modern dark-mode glassmorphism system), JavaScript SPA.
- **Backend**: Node.js, Express REST API, native WebSockets (`ws` protocol handler).
- **Database**: SQLite (`server/db/uzhavar.sqlite` via `better-sqlite3`).
- **Security**: JWT Authentication, bcrypt password hashing, role-based authorization.
