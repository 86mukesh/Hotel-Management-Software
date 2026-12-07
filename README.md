# 👑 Grand Royal Palace - Luxury 5-Star Hotel Management System (PMS)

A comprehensive, state-of-the-art **Property Management System (PMS)** and **Food & Beverage (F&B) Point of Sale (POS)** designed for luxury 5-star hotels, resorts, and boutique hospitality properties.

---

## 🌟 Key Features & Capabilities

### 1. 🎛️ Live Dashboard & Real-Time KPI Analytics
- **Live Occupancy Gauge**: Visual multi-segment bar displaying real-time occupancy percentages (`Available`, `Occupied`, `Housekeeping / Cleaning`, `Maintenance`).
- **Financial Metrics**: Real-time room revenue, dining sales, active bookings count, and monthly payroll tracking with Indian Rupee (`₹`) formatting.
- **Interactive 45-Room Matrix**:
  - 45 Luxury suites spread across 3 floors (Deluxe 101-115, Executive Suites 201-215, Presidential Suites 301-315).
  - Color-coded live status with guest name badges.
  - Live search by room number, suite type, or guest name.
  - Status quick filters (`All`, `Available`, `Occupied`, `Cleaning`).

### 2. 📅 Per-Day Income & Daily Revenue Tracker (प्रति दिन की कमाई)
- **Daily Financial Audit**: Real-time breakdown of total income earned on any chosen date.
- **Combined Tracking**: Room Bookings Revenue + Restaurant Dining Orders = Total Day Income.
- **Date Picker & Quick Filters**: Pick any date or use `[Today]` and `[Yesterday]` shortcuts.
- **Itemized Day Breakdown**: View every individual room booking and dining ticket recorded on that specific date.

### 3. 🛏️ Luxury Room Catalog, 360° Virtual Tour & Price Editor
- **Room Price Editing**: Change any room's price per night directly with the **"✏️ Edit Price"** button in the details modal or on room cards.
- **Bulk Category Tariffs**: Option to update standard pricing for all 15 rooms in a suite category (Deluxe, Executive Suite, Presidential Suite) with a single click.
- **High-Definition Imagery**: Curated high-resolution architectural photography for each category.
- **Interactive 360° Panorama Simulator**: HTML5 Canvas engine with drag-to-pan physics and ambient perspective rendering.
- **Housekeeping Quick-Switch**: Instantly mark rooms as `Available`, `Housekeeping`, `Maintenance`, or `Occupied`.
- **Suite Specifications**: Square footage, bed types, luxury amenities, and pricing per night.

### 4. 🍽️ Dining & Room Service POS & Menu Price Manager
- **Menu Price Manager**: Change any dish's price or add new custom dishes with description and category using **"✏️ Edit Menu Prices & Add Dish"**.
- **Categorized Menu**: Starters, Main Course, Luxury Desserts, and Artisanal Beverages with pricing and descriptions.
- **Folio Billing**: Direct room service charging linked to occupied guest rooms.
- **Date-Tracked Orders**: Orders are recorded with date and time stamps for daily revenue reporting.
- **Cart Controls**: Add items, adjust quantities (`+` / `-`), calculate subtotal in real-time.
- **Order Tickets**: Live order feed with timestamps and bill status.

### 5. 👥 Staff & Payroll Management
- **Staff Directory**: Roles (General Manager, Front Desk, Housekeeping, Executive Chef, Security), shift timings, and joining dates.
- **1-Click Salary Disbursement**: Easily toggle employee salary between `Paid` and `Pending`.
- **Financial Overview**: Total monthly payroll expenditure and paid/pending employee count.
- **CRUD Operations**: Add new staff members or remove records.

### 6. 🤝 Hotel Owners & Partners Management (होटल मालिक व पार्टनर)
- **Partner Registry**: Add, view, edit, and remove hotel business partners and owners.
- **Equity Share Allocation**: Set and adjust ownership percentage shares (%) with a real-time equity distribution visual bar.
- **Capital Investment Tracking**: Track capital invested by each partner.
- **Real-Time Revenue Distribution**: Automatic calculation of estimated revenue profit shares based on live hotel revenues (Rooms + Dining).
- **Edit & Management Modals**: Update partner roles, contact details, equity shares, and legal notes anytime with **"✏️ Edit"**.

### 7. 📋 Reservations & GST Tax Invoicing
- **Check-in Engine**: Guest registration with contact information, ID proof (Aadhaar, Passport, Driving License), guest count, check-in/out dates, and automated night/rate calculation.
- **Check-Out & Settlement**: Settle total room bill + all dining orders in one click; automatically releases the room to Housekeeping (`Cleaning`).
- **Official GST Tax Invoice**:
  - Printable guest and stay details, room tariff, and itemized room-service orders when order records are available.
  - Indian GST calculation: CGST (6%), SGST (6%), and Luxury Hospitality Cess (2%).
  - Selectable 10% and 20% invoice offers; the chosen discount is saved with the booking and applied before GST.
  - Draw and save a guest electronic signature with a mouse, stylus, or touch screen; the saved signature appears on the invoice and stays with its booking.
  - One-click print / save to PDF with dedicated responsive `@media print` styling.

### 8. 🗄️ Dual-Mode Database Engine & Central Server
- **Browser IndexedDB Engine**: High-performance, multi-megabyte structured database built into the browser (`GrandRoyalPalaceDB`). Supports ACID transactions across separate Object Stores (`rooms`, `bookings`, `orders`, `staff`, `partners`, `menu`, `settings`).
- **Browser storage**: The app also mirrors data in LocalStorage for quick startup and offline use. Browser-only mode stores data on that device and browser profile.
- **Offline backup and recovery**: Changes are saved to the browser while the central API is unavailable. When reconnecting to a populated server, the app asks whether to restore the saved browser copy or use the central records; the choice is explicit to prevent silent data loss.
- **Central Node.js REST API Server (`server.js`)**:
  - Run the hotel database on a central machine so multiple computers, front-desk staff, and managers can access the exact same data simultaneously!
  - Optional MySQL persistence with separate tables for rooms, bookings, dining orders, staff, partners, menu items, customer accounts, room ratings, hotel settings, and database metadata.
  - JSON file persistence (`hotel_database.json`) remains available when MySQL is not configured.
  - Administrator sign-in protects PMS data and management APIs. Customers use their own verified email, receive a generated customer ID, and can optionally generate a strong password during sign-up. Accounts require email verification before sign-in or booking access; passwords are salted and hashed, and sessions use HttpOnly cookies. Customer credentials are never included in the management data-sync API.
  - When the central server is connected, bookings and customer accounts are kept on its configured database instead of being copied to the browser's booking cache.
  - Dining POS dish photos can be uploaded through `POST /api/menu-image`; uploaded files are stored under `uploads/menu-images/`, and their URLs are saved with menu items through the existing `/api/menu` and `/api/data` APIs. In browser-only mode, compressed photos stay in that browser's local data.
- **1-Click Server Launcher (`start-server.bat`)**: Double-click on Windows to start the database server instantly on `http://localhost:3000`.
- **Database Management Console**: Real-time table row counters, manual database synchronization, database optimization & vacuuming, JSON export & restore.
- **Android app**: Capacitor packages both hotel and customer screens into an installable debug APK. First launch asks for the hotel's HTTPS API address; Android-origin access must be allowed with `CORS_ORIGINS=https://localhost` on the server.

### 9. 👤 Customer Accounts, Room Ratings & WhatsApp
- **Customer portal** (`/guest.html`): Customers can create an account or sign in, and see only bookings whose email matches their account.
- **Privacy-conscious account data**: Collects name, email and phone with explicit consent. Email verification prevents a customer from claiming another person's booking by entering their email. Passwords are stored as salted scrypt hashes. Booking names, contact details, account data and ratings are persisted centrally in MySQL or the private JSON database file.
- **Verified room ratings**: Every customer room card shows its average star rating. A signed-in customer can rate (and update their rating for) a room only after a completed stay recorded against the same account email.
- **WhatsApp click-to-chat**: Set the hotel's WhatsApp number, including country code, under **Settings → Hotel Property Details**. On phones, links open the WhatsApp app directly when installed, with a web-chat fallback. Customers choose when to open WhatsApp; the app does not automatically send customer data.
- **Day and night themes**: Staff and guest pages share a saved theme preference. Night mode is the default.

---

## 🚀 How to Run

### Option 1: Direct Offline Browser (Zero Setup)
1. Double-click `index.html` in any web browser.
2. The system automatically initializes the **Browser IndexedDB Database** with full offline persistence.

### Option 2: Central Database Server (Multi-Device / Network)
1. Install the project dependencies by running `npm install`.
2. Copy `.env.example` to `.env`. Set a private `ADMIN_PASSWORD` of at least 12 characters (and optionally change `ADMIN_USERNAME`). The server uses `hotel_database.json` by default. To enable administrator password-reset links and customer registration, set `ADMIN_EMAIL`, `PUBLIC_BASE_URL` to the actual customer-portal base URL, and the hotel's `SMTP_*` settings. Customer registration remains unavailable until email verification is configured. To use MySQL instead of JSON storage, uncomment and configure the optional `MYSQL_*` settings (see [MySQL setup](#mysql-setup)). Never commit or share `.env`.
3. Double-click **`start-server.bat`** (or run `npm start` in terminal). By default, the server listens only on this computer (`HOST=127.0.0.1`).
4. Open `http://localhost:3000` for local use. Sign in to the PMS with the administrator credentials from `.env`; customers use `http://localhost:3000/guest.html`. If the static page is opened through the common local preview port `5500`, it automatically connects to the API on port `3000`.
5. To allow other devices on a trusted local network to connect, set `HOST=0.0.0.0` in `.env`, restrict port 3000 with the machine's firewall, and use the server computer's local IP address. Do not expose this plain-HTTP server to the public internet or send passwords/customer information over an untrusted network; use an HTTPS reverse proxy for public access.
6. Configure the WhatsApp country-code number in **Settings → Hotel Property Details**. For a first run with an empty database, the PMS initializes the hotel's room and demo records.

Browser-only mode is intended for local/offline use and does not share customer accounts between devices. The central server is required for customer registration, shared bookings, reviews and WhatsApp configuration.

### Hosting the server
GitHub stores this project's source code; it does not run the Node.js API server. GitHub Pages alone cannot provide customer registration, email verification, shared bookings, or the database. Run `server.js` on a Node.js host or hotel server, configure its private environment variables there, and point the customer portal to that server. Do not put `.env`, SMTP passwords, database credentials, or customer data in the repository.

#### Render preview

The root `render.yaml` defines a free Render web service that serves both the app and Node API. In the Render Dashboard, create a Blueprint from this GitHub repository and provide `ADMIN_PASSWORD` (at least 12 characters), `MYSQL_HOST`, `MYSQL_DATABASE`, `MYSQL_USER`, and `MYSQL_PASSWORD`. Use a MySQL database reachable from Render, a dedicated least-privilege database user, and TLS; if your provider requires a custom CA certificate, add it as `MYSQL_SSL_CA` in Render. The Blueprint allows the Android app's `https://localhost` origin by default. SMTP is optional: add the `SMTP_*` settings in Render if you want customer verification and administrator password-reset emails. GitHub Actions deploying Pages does not create or deploy the Render service; create/sync the Blueprint in Render and use its generated service URL.

The free Render plan is for previews, not production: it sleeps after 15 minutes without traffic and can take about a minute to wake. The main hotel records live in MySQL. Without a persistent disk, administrator credential changes and password-reset links are disabled; change `ADMIN_USERNAME` or `ADMIN_PASSWORD` in Render's environment settings instead. Menu photos are stored inline with menu data in MySQL. Render automatically supplies the public URL used by customer email-verification links; `PUBLIC_BASE_URL` can override it if you use a custom domain.

Use the Render service URL for the shared, server-backed app. The GitHub Pages URL remains a static preview and does not provide the central API; the staff dashboard uses browser-local data there, while the customer portal requires a configured HTTPS API server URL.

After signing in to a server with persistent storage, use **Settings → Admin Account** to change the administrator username, password, or both. The current password must be confirmed; new passwords must be 10–128 characters, and the username must be 3–64 characters with no spaces. The current session stays active and other administrator sessions are signed out. Updated credentials are saved centrally as a salted password hash in the git-ignored `hotel_admin_credentials.json` file.

The staff sign-in screen can also email a one-time password-reset link to `ADMIN_EMAIL` on servers with persistent storage. Reset passwords are stored as salted hashes in `hotel_admin_credentials.json` and take precedence over `ADMIN_PASSWORD`; a custom username is preserved. Removing that file and restarting the server restores both credentials from `.env`.

### Android APK
1. Install Node.js 22, JDK 21, and Android SDK Platform 36 / Build Tools 36.0.0. Set `JAVA_HOME`, `ANDROID_HOME`, and `ANDROID_SDK_ROOT` to those installations. The `build-apk.bat` launcher uses the project-local `android-tooling` paths when present; npm and Gradle caches/build temp files stay on D: for this Windows setup.
2. Run `build-apk.bat` from the project folder. It builds a debug APK at `dist/GrandRoyalPalace-debug.apk`; the JSON database stays in `D:\Hotel Management Software\hotel_database.json`.
3. Configure the hotel with an HTTPS address and set `CORS_ORIGINS=https://localhost` in the server `.env` (the Render Blueprint sets this automatically). On first launch in the APK, enter that HTTPS server URL. Do not enter `localhost` as the hotel's server URL in Android; there it refers to the phone itself. Use the deployed Render service URL or another HTTPS URL reachable from the phone. Customer accounts and ratings need a working central server; they do not sync offline.
4. The debug APK is suitable for testing/sideloading. A Play Store/release APK must be signed with the hotel's own private signing key.

### MySQL Setup
1. Create a database in MySQL, for example:
   ```sql
   CREATE DATABASE hotel_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Copy `.env.example` to `.env`; set `ADMIN_PASSWORD` to a private password with at least 12 characters, set `ADMIN_EMAIL`, the SMTP host/port/sender and `PUBLIC_BASE_URL` for password reset and customer verification emails, and uncomment/configure `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, and `MYSQL_PASSWORD` for your MySQL server.
3. Run `npm install` and then start the app. The server creates its required tables automatically. Keep `.env` private; it contains database credentials.
4. Existing records from `hotel_database.json` are imported automatically when the configured MySQL tables are empty.

---

## 📂 Project Architecture

```
Hotel Management Software/
├── index.html          # Clean HTML5 UI, modals, database management console
├── guest.html          # Customer account, booking history, room ratings and WhatsApp portal
├── guest.js            # Customer portal flows and privacy-safe rendering
├── app-config.js       # Web/native runtime switch used by the APK asset builder
├── style.css           # Imperial Gold luxury styling, responsive grid & print stylesheet
├── script.js           # Core PMS logic, IndexedDB client database & REST API connector
├── server.js           # Central REST Database Server (MySQL or JSON-file storage)
├── android/            # Capacitor Android project
├── dist/               # Built debug APK
├── .env.example        # Environment template (private .env is git-ignored)
├── build-web.js        # Prepares app assets for Capacitor
├── capacitor.config.json # Capacitor Android app configuration
├── build-apk.bat       # D-drive Android APK build launcher
├── start-server.bat    # 1-Click Windows launcher for the database server
├── package.json        # Node.js project configuration
└── README.md           # Documentation & user manual
```
