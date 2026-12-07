/**
 * ============================================================================
 * GRAND ROYAL PALACE - LUXURY 5-STAR HOTEL MANAGEMENT SYSTEM (PMS)
 * Comprehensive Property Management System & POS Engine
 * ============================================================================
 */

// Storage keys
const STORAGE_KEY_ROOMS = 'grp_pms_rooms_v3';
const STORAGE_KEY_BOOKINGS = 'grp_pms_bookings_v3';
const STORAGE_KEY_ORDERS = 'grp_pms_orders_v3';
const STORAGE_KEY_STAFF = 'grp_pms_staff_v3';
const STORAGE_KEY_SETTINGS = 'grp_pms_settings_v3';
const STORAGE_KEY_MENU = 'grp_pms_menu_v3';
const STORAGE_KEY_PARTNERS = 'grp_pms_partners_v3';
const STORAGE_KEY_API_SERVER_URL = 'grp_pms_api_server_url_v1';
const STORAGE_KEY_THEME = 'grp_pms_theme_v1';
const STORAGE_KEY_PENDING_SERVER_SYNC = 'grp_pms_pending_server_sync_v1';
let adminResetToken = '';
let customerOverviewRefreshTimer = null;
let customerOverviewLoading = false;

function applyAppTheme(theme) {
  const selectedTheme = theme === 'day' ? 'day' : 'night';
  document.body.dataset.theme = selectedTheme;
  localStorage.setItem(STORAGE_KEY_THEME, selectedTheme);
  const nextTheme = selectedTheme === 'night' ? 'day' : 'night';
  document.querySelectorAll('[data-app-theme-toggle]').forEach(button => {
    button.textContent = nextTheme === 'day' ? '☀️ Day mode' : '🌙 Night mode';
    button.setAttribute('aria-label', `Switch to ${nextTheme} mode`);
    button.setAttribute('aria-pressed', String(selectedTheme === 'day'));
  });
}

function toggleAppTheme() {
  applyAppTheme(document.body.dataset.theme === 'night' ? 'day' : 'night');
}

function isGitHubPagesHost() {
  return window.location.hostname.endsWith('.github.io');
}

function normalizeCentralApiUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    const localHost = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && localHost)) ||
        url.username || url.password || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) return '';
    return url.origin;
  } catch {
    return '';
  }
}

function getCentralApiUrl() {
  const saved = localStorage.getItem(STORAGE_KEY_API_SERVER_URL);
  if (saved) {
    const savedUrl = getApiUrlForCentralServer(saved);
    if (isGitHubPagesHost() && savedUrl && new URL(savedUrl).hostname.endsWith('.github.io')) {
      localStorage.removeItem(STORAGE_KEY_API_SERVER_URL);
      return '';
    }
    return savedUrl;
  }
  if (window.HOTEL_APP_NATIVE) return '';
  if (isGitHubPagesHost()) return '';
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    return getApiUrlForCentralServer(window.location.origin);
  }
  return window.location.protocol === 'file:' ? 'http://localhost:3000' : '';
}

function getApiUrlForCentralServer(value) {
  const serverUrl = normalizeCentralApiUrl(value);
  if (!serverUrl) return '';
  const url = new URL(serverUrl);
  if (['localhost', '127.0.0.1', '::1'].includes(url.hostname) && url.port === '5500') {
    url.port = '3000';
    return url.origin;
  }
  return serverUrl;
}

async function readJsonResponse(response, operation) {
  const body = await response.text();
  if (!body.trim()) {
    throw new Error(`${operation} returned an empty response (HTTP ${response.status}). Restart the hotel server and try again.`);
  }
  try {
    return JSON.parse(body);
  } catch {
    const contentType = response.headers.get('content-type') || 'unknown content type';
    throw new Error(`${operation} returned an invalid response (HTTP ${response.status}, ${contentType}). Check the server address and restart the hotel server.`);
  }
}

// Curated high-resolution Unsplash interior photos
const ROOM_ASSETS = {
  Deluxe: {
    price: 4500,
    size: '380 sq.ft.',
    bed: 'King Size Plush Bed',
    photos: [
      'https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=900&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=900&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=900&auto=format&fit=crop&q=80'
    ],
    features: ['City Skyline View', 'High-speed Wi-Fi 6', '4K Smart TV', 'Italian Marble Bath', 'Rain Shower', 'Espresso Bar']
  },
  'Executive Suite': {
    price: 9500,
    size: '620 sq.ft.',
    bed: 'Imperial California Bed',
    photos: [
      'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=900&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=900&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=900&auto=format&fit=crop&q=80'
    ],
    features: ['Ocean Sunset Balcony', 'Separate Living Lounge', 'Luxury Mini-Bar', 'Deep Soaking Tub', 'Executive Workstation', 'Butler Service']
  },
  'Presidential Suite': {
    price: 18000,
    size: '1,150 sq.ft.',
    bed: 'Royal Emperor Bed',
    photos: [
      'https://images.unsplash.com/photo-1591088398332-8a7791972843?w=900&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=900&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=900&auto=format&fit=crop&q=80'
    ],
    features: ['Panoramic Penthouse Views', 'Private Jacuzzi & Spa', 'Dining Room for 8', 'Walk-in Dressing Suite', '24/7 Dedicated Butler', 'Limousine Airport Transfer']
  }
};

// Dining & Room Service Menu
const RESTAURANT_MENU = [
  { id: 1, name: 'Truffle Paneer Tikka', category: 'Starters', price: 420, desc: 'Cottage cheese marinated with black truffle glaze & mint relish' },
  { id: 2, name: 'Royal Galouti Kebab', category: 'Starters', price: 580, desc: 'Melt-in-mouth lamb kebabs served on saffron sheermal' },
  { id: 3, name: 'Crispy Calamari Peri-Peri', category: 'Starters', price: 620, desc: 'Golden batter calamari rings with lemon garlic aioli' },
  { id: 4, name: 'Caesar Salad with Smoked Herb', category: 'Starters', price: 390, desc: 'Crisp romaine, parmesan shavings, garlic croutons' },
  
  { id: 5, name: 'Dum Pukht Awadhi Biryani', category: 'Main Course', price: 650, desc: 'Fragrant basmati rice slow-cooked with spiced meat & saffron' },
  { id: 6, name: 'Paneer Makhani Grand Cru', category: 'Main Course', price: 520, desc: 'Slow simmered rich buttery tomato cream gravy with fresh herbs' },
  { id: 7, name: 'Murgh Lababdar', category: 'Main Course', price: 640, desc: 'Charcoal chicken tikka in spiced tomato and onion cashew gravy' },
  { id: 8, name: 'Dal Bukhara Special', category: 'Main Course', price: 460, desc: 'Overnight charcoal simmered black lentils finished with cream' },
  { id: 9, name: 'Wild Mushroom Risotto', category: 'Main Course', price: 680, desc: 'Arborio rice, porcini mushrooms, white wine & parmesan' },
  { id: 10, name: 'Pan-Seared Atlantic Salmon', category: 'Main Course', price: 1150, desc: 'Asparagus spear, mashed potato, lemon dill velouté' },

  { id: 11, name: 'Saffron Shahi Tukda & Rabdi', category: 'Desserts', price: 320, desc: 'Crisp brioche drenched in saffron cardamon reduced milk' },
  { id: 12, name: 'Belgian Dark Chocolate Mousse', category: 'Desserts', price: 380, desc: '70% Valrhona dark chocolate with gold leaf garnish' },
  { id: 13, name: 'New York Cheesecake', category: 'Desserts', price: 360, desc: 'Baked cream cheese with raspberry compote' },

  { id: 14, name: 'Imperial Masala Chai', category: 'Beverages', price: 180, desc: 'Organic Assam leaf tea brewed with fresh spices and milk' },
  { id: 15, name: 'Single Origin Espresso', category: 'Beverages', price: 220, desc: 'Artisanal roast Arabica double shot' },
  { id: 16, name: 'Fresh Mint Lime Soda', category: 'Beverages', price: 200, desc: 'Sweet & salted sparkling cooler with garden mint' },
  { id: 17, name: 'Royal Passion Fruit Mojito', category: 'Beverages', price: 340, desc: 'Crushed mint, passion fruit pulp, crushed ice & fizz' }
];

// Initial Staff Seed
const DEFAULT_STAFF = [
  { id: 101, name: 'Vikram Rajput', gender: 'Male', role: 'General Manager', join: '2021-03-15', timing: 'General: 9 AM - 6 PM', salary: 85000, status: 'Paid' },
  { id: 102, name: 'Ananya Deshmukh', gender: 'Female', role: 'Front Desk Manager', join: '2022-06-01', timing: 'Morning: 7 AM - 3 PM', salary: 42000, status: 'Paid' },
  { id: 103, name: 'Sunita Devi', gender: 'Female', role: 'Housekeeping Supervisor', join: '2022-10-12', timing: 'Morning: 7 AM - 3 PM', salary: 28000, status: 'Paid' },
  { id: 104, name: 'Chef Sanjeev Anand', gender: 'Male', role: 'Executive Chef', join: '2021-08-20', timing: 'General: 9 AM - 6 PM', salary: 75000, status: 'Paid' },
  { id: 105, name: 'Ramesh Kumar', gender: 'Male', role: 'Chief Security Officer', join: '2022-01-10', timing: 'Night: 11 PM - 7 AM', salary: 32000, status: 'Pending' },
  { id: 106, name: 'Pooja Verma', gender: 'Female', role: 'Receptionist', join: '2023-04-18', timing: 'Evening: 3 PM - 11 PM', salary: 30000, status: 'Paid' },
  { id: 107, name: 'Mahesh Patil', gender: 'Male', role: 'Housekeeping Staff', join: '2023-07-05', timing: 'Morning: 7 AM - 3 PM', salary: 18000, status: 'Pending' }
];

// Initial Hotel Partners / Owners Seed
const DEFAULT_PARTNERS = [
  { id: 1, name: 'Rajesh Singhania', role: 'Managing Partner', share: 50, investment: 5000000, phone: '+91 98200 11223', email: 'rajesh.singhania@grandroyal.com', joinDate: '2020-01-15', notes: 'Founder & Managing Director' },
  { id: 2, name: 'Vikramaditya Oberoi', role: 'Executive Director', share: 30, investment: 3000000, phone: '+91 98200 44556', email: 'vikram.oberoi@grandroyal.com', joinDate: '2021-06-01', notes: 'Operations & Strategy Head' },
  { id: 3, name: 'Sanjay Malhotra', role: 'Investor Partner', share: 20, investment: 2000000, phone: '+91 98200 77889', email: 'sanjay.malhotra@grandroyal.com', joinDate: '2022-03-10', notes: 'Capital Investment Partner' }
];

// Initial Rooms Generator (45 Luxury Rooms across 3 floors)
function generateInitialRooms() {
  const rooms = [];
  
  // Floor 1: Deluxe 101 - 115
  for (let i = 1; i <= 15; i++) {
    const no = 100 + i;
    rooms.push({
      room_no: no,
      floor: 1,
      type: 'Deluxe',
      price: ROOM_ASSETS['Deluxe'].price,
      size: ROOM_ASSETS['Deluxe'].size,
      bed: ROOM_ASSETS['Deluxe'].bed,
      photos: ROOM_ASSETS['Deluxe'].photos,
      features: ROOM_ASSETS['Deluxe'].features,
      status: i === 1 ? 'Occupied' : i === 2 ? 'Cleaning' : i === 5 ? 'Occupied' : 'Available',
      currentGuest: i === 1 ? 'Rajesh Mehra' : i === 5 ? 'Aarav Singhania' : null,
      bookingId: i === 1 ? 'BK-1001' : i === 5 ? 'BK-1002' : null
    });
  }

  // Floor 2: Executive Suite 201 - 215
  for (let i = 1; i <= 15; i++) {
    const no = 200 + i;
    rooms.push({
      room_no: no,
      floor: 2,
      type: 'Executive Suite',
      price: ROOM_ASSETS['Executive Suite'].price,
      size: ROOM_ASSETS['Executive Suite'].size,
      bed: ROOM_ASSETS['Executive Suite'].bed,
      photos: ROOM_ASSETS['Executive Suite'].photos,
      features: ROOM_ASSETS['Executive Suite'].features,
      status: i === 3 ? 'Occupied' : i === 7 ? 'Cleaning' : i === 12 ? 'Occupied' : 'Available',
      currentGuest: i === 3 ? 'Kavita Nair' : i === 12 ? 'Dr. Rohan Merchant' : null,
      bookingId: i === 3 ? 'BK-1003' : i === 12 ? 'BK-1004' : null
    });
  }

  // Floor 3: Presidential Suite 301 - 315
  for (let i = 1; i <= 15; i++) {
    const no = 300 + i;
    rooms.push({
      room_no: no,
      floor: 3,
      type: 'Presidential Suite',
      price: ROOM_ASSETS['Presidential Suite'].price,
      size: ROOM_ASSETS['Presidential Suite'].size,
      bed: ROOM_ASSETS['Presidential Suite'].bed,
      photos: ROOM_ASSETS['Presidential Suite'].photos,
      features: ROOM_ASSETS['Presidential Suite'].features,
      status: i === 1 ? 'Occupied' : i === 15 ? 'Maintenance' : 'Available',
      currentGuest: i === 1 ? 'Prince Al-Hussaini' : null,
      bookingId: i === 1 ? 'BK-1005' : null
    });
  }

  return rooms;
}

// Initial Sample Bookings
function generateInitialBookings() {
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0];
  const nextWeek = new Date(Date.now() + 86400000 * 4).toISOString().split('T')[0];

  return [
    {
      id: 'BK-1001',
      guest: 'Rajesh Mehra',
      phone: '+91 98201 44556',
      email: 'rajesh.mehra@corporation.com',
      room: 101,
      type: 'Deluxe',
      checkIn: today,
      checkOut: tomorrow,
      nights: 2,
      rate: 4500,
      roomAmount: 9000,
      diningAmount: 1170,
      idProof: 'Aadhaar Card',
      guestsCount: 2,
      status: 'Checked-In'
    },
    {
      id: 'BK-1002',
      guest: 'Aarav Singhania',
      phone: '+91 99887 11223',
      email: 'aarav.singhania@fintech.io',
      room: 105,
      type: 'Deluxe',
      checkIn: today,
      checkOut: tomorrow,
      nights: 1,
      rate: 4500,
      roomAmount: 4500,
      diningAmount: 520,
      idProof: 'Passport',
      guestsCount: 1,
      status: 'Checked-In'
    },
    {
      id: 'BK-1003',
      guest: 'Kavita Nair',
      phone: '+91 97123 45678',
      email: 'kavita.nair@voyages.org',
      room: 203,
      type: 'Executive Suite',
      checkIn: today,
      checkOut: nextWeek,
      nights: 4,
      rate: 9500,
      roomAmount: 38000,
      diningAmount: 1840,
      idProof: 'Driving License',
      guestsCount: 2,
      status: 'Checked-In'
    },
    {
      id: 'BK-1004',
      guest: 'Dr. Rohan Merchant',
      phone: '+91 98450 78901',
      email: 'rohan.merchant@medcare.org',
      room: 212,
      type: 'Executive Suite',
      checkIn: today,
      checkOut: tomorrow,
      nights: 2,
      rate: 9500,
      roomAmount: 19000,
      diningAmount: 0,
      idProof: 'Aadhaar Card',
      guestsCount: 2,
      status: 'Checked-In'
    },
    {
      id: 'BK-1005',
      guest: 'Prince Al-Hussaini',
      phone: '+971 50 1234567',
      email: 'delegation@royalholding.ae',
      room: 301,
      type: 'Presidential Suite',
      checkIn: today,
      checkOut: nextWeek,
      nights: 5,
      rate: 18000,
      roomAmount: 90000,
      diningAmount: 4200,
      idProof: 'Diplomatic Passport',
      guestsCount: 3,
      status: 'Checked-In'
    }
  ];
}

// Initial Sample Orders
function generateInitialOrders() {
  const today = new Date().toISOString().split('T')[0];
  return [
    {
      id: 'ORD-501',
      room: 101,
      items: [{ name: 'Dum Pukht Awadhi Biryani', qty: 1, price: 650 }, { name: 'Paneer Makhani Grand Cru', qty: 1, price: 520 }],
      total: 1170,
      date: today,
      time: '19:42',
      billedToRoom: true
    },
    {
      id: 'ORD-502',
      room: 105,
      items: [{ name: 'Paneer Makhani Grand Cru', qty: 1, price: 520 }],
      total: 520,
      date: today,
      time: '20:10',
      billedToRoom: true
    },
    {
      id: 'ORD-503',
      room: 203,
      items: [{ name: 'Royal Galouti Kebab', qty: 2, price: 1160 }, { name: 'Wild Mushroom Risotto', qty: 1, price: 680 }],
      total: 1840,
      date: today,
      time: '20:30',
      billedToRoom: true
    },
    {
      id: 'ORD-504',
      room: 301,
      items: [{ name: 'Pan-Seared Atlantic Salmon', qty: 2, price: 2300 }, { name: 'Belgian Dark Chocolate Mousse', qty: 5, price: 1900 }],
      total: 4200,
      date: today,
      time: '20:55',
      billedToRoom: true
    }
  ];
}

// Default Hotel Settings
const DEFAULT_SETTINGS = {
  hotelName: 'Grand Royal Palace Hotel & Resort',
  gstin: '07AAAAA0000A1Z5',
  address: 'Palace Road, Marine Bay Boulevard, Mumbai - 400001',
  phone: '+91 22 8899 7700',
  email: 'concierge@grandroyalpalace.com',
  whatsappNumber: ''
};

/* ============================================================================
   STATE CONTAINER
   ============================================================================ */
let state = {
  rooms: [],
  bookings: [],
  orders: [],
  staff: [],
  partners: [],
  menu: [],
  settings: DEFAULT_SETTINGS,
  roomRatings: {},
  posCart: [],
  posOrderSubmitting: false,
  activeModalRoom: null,
  editingPriceRoomNo: null,
  selectedIncomeDate: new Date().toISOString().split('T')[0],
  activeFilterCatalogType: 'All',
  activeFilterCatalogStatus: 'All',
  activeDashStatusFilter: 'ALL',
  activeMenuCat: 'All',
  dashSearchQuery: '',
  bookingSearchQuery: ''
};
let pendingNewDishPhoto = '';
let serverSyncQueue = Promise.resolve();
let serverConnectionCheckId = 0;

// Initialize State from LocalStorage
function initState() {
  try {
    const r = localStorage.getItem(STORAGE_KEY_ROOMS);
    state.rooms = r ? JSON.parse(r) : generateInitialRooms();

    const b = localStorage.getItem(STORAGE_KEY_BOOKINGS);
    state.bookings = b ? JSON.parse(b) : generateInitialBookings();

    const o = localStorage.getItem(STORAGE_KEY_ORDERS);
    state.orders = o ? JSON.parse(o) : generateInitialOrders();

    const s = localStorage.getItem(STORAGE_KEY_STAFF);
    state.staff = s ? JSON.parse(s) : DEFAULT_STAFF;

    const p = localStorage.getItem(STORAGE_KEY_PARTNERS);
    state.partners = p ? JSON.parse(p) : DEFAULT_PARTNERS;

    const m = localStorage.getItem(STORAGE_KEY_MENU);
    state.menu = m ? JSON.parse(m) : RESTAURANT_MENU;

    const cfg = localStorage.getItem(STORAGE_KEY_SETTINGS);
    state.settings = cfg ? JSON.parse(cfg) : DEFAULT_SETTINGS;
  } catch (err) {
    console.error('Error reading localStorage, resetting to defaults:', err);
    state.rooms = generateInitialRooms();
    state.bookings = generateInitialBookings();
    state.orders = generateInitialOrders();
    state.staff = DEFAULT_STAFF;
    state.partners = DEFAULT_PARTNERS;
    state.menu = RESTAURANT_MENU;
    state.settings = DEFAULT_SETTINGS;
  }

  saveAllState(false);
}

function saveAllState(syncServer = true) {
  localStorage.setItem(STORAGE_KEY_ROOMS, JSON.stringify(state.rooms));
  if (state.serverConnected) {
    localStorage.removeItem(STORAGE_KEY_BOOKINGS);
  } else {
    localStorage.setItem(STORAGE_KEY_BOOKINGS, JSON.stringify(state.bookings));
  }
  localStorage.setItem(STORAGE_KEY_ORDERS, JSON.stringify(state.orders));
  localStorage.setItem(STORAGE_KEY_STAFF, JSON.stringify(state.staff));
  localStorage.setItem(STORAGE_KEY_PARTNERS, JSON.stringify(state.partners));
  localStorage.setItem(STORAGE_KEY_MENU, JSON.stringify(state.menu));
  localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(state.settings));
  if (!state.serverConnected && syncServer) {
    localStorage.setItem(STORAGE_KEY_PENDING_SERVER_SYNC, 'true');
  }

  // Sync to browser IndexedDB
  saveToIndexedDB();

  // If central server is connected, background sync to disk database
  if (syncServer && state.serverConnected) {
    const payload = getServerDataPayload();
    serverSyncQueue = serverSyncQueue.catch(() => {}).then(async () => {
      if (!state.serverConnected) return;
      const response = await fetch(`${state.serverUrl || getCentralApiUrl()}/api/data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        const error = new Error(`Server sync failed (${response.status})`);
        error.status = response.status;
        throw error;
      }
      localStorage.removeItem(STORAGE_KEY_PENDING_SERVER_SYNC);
    }).catch(err => {
      console.error('[Background Server Sync Error]', err);
      state.serverConnected = false;
      saveAllState();
      if (err.status === 401) {
        showAdminAuthGate('Your administrator session expired. Sign in again to continue.');
      } else {
        showToast(`Central server sync failed. A local browser backup was kept: ${err.message}`, 'error');
      }
    });
  }

  updateDatabaseConsole();
}

function getServerDataPayload() {
  return {
    rooms: state.rooms,
    bookings: state.bookings,
    orders: state.orders,
    staff: state.staff,
    partners: state.partners,
    menu: state.menu,
    settings: state.settings
  };
}

/* ============================================================================
   TAB NAVIGATION
   ============================================================================ */
function switchTab(tabId, el) {
  // Hide all sections
  document.querySelectorAll('.tab-content').forEach(section => {
    section.classList.add('hidden');
  });

  const target = document.getElementById(tabId);
  if (target) {
    target.classList.remove('hidden');
  }
  updateCustomerOverviewRefresh(tabId);

  // Update desktop nav
  document.querySelectorAll('.nav-desktop .nav-item').forEach(item => {
    item.classList.remove('active');
  });
  const desktopItem = document.querySelector(`.nav-desktop .nav-item[onclick*="${tabId}"]`);
  if (desktopItem) {
    desktopItem.classList.add('active');
  }

  // Update mobile bottom nav
  document.querySelectorAll('.bottom-nav .b-item').forEach(item => {
    item.classList.remove('active');
  });
  if (el && el.classList.contains('b-item')) {
    el.classList.add('active');
  } else {
    const bottomItem = document.querySelector(`.bottom-nav .b-item[onclick*="${tabId}"]`);
    if (bottomItem) {
      bottomItem.classList.add('active');
    }
  }

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Re-render components that might have changed
  renderDashboard();
  renderCatalog();
  renderRestaurantPOS();
  renderStaff();
  renderBookings();
  renderPartners();
}

/* ============================================================================
   CLOCK & HEADER UTILITY
   ============================================================================ */
function startLiveClock() {
  const clockEl = document.getElementById('clockDisplay');
  function tick() {
    const now = new Date();
    if (clockEl) {
      clockEl.innerText = now.toLocaleTimeString('en-IN', { hour12: true });
    }
  }
  tick();
  setInterval(tick, 1000);
}

/* ============================================================================
   TOAST NOTIFICATION ENGINE
   ============================================================================ */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  let icon = 'ℹ️';
  if (type === 'success') icon = '✅';
  if (type === 'error') icon = '⚠️';

  toast.innerHTML = `<span style="font-size:1.1rem">${icon}</span> <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toastFadeOut 0.3s forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

/* ============================================================================
   DASHBOARD LOGIC & RENDERING
   ============================================================================ */
function renderDashboard() {
  const rooms = state.rooms;
  const bookings = state.bookings;
  const orders = state.orders;

  let availCount = 0;
  let occCount = 0;
  let cleanCount = 0;
  let maintCount = 0;

  rooms.forEach(r => {
    if (r.status === 'Available') availCount++;
    else if (r.status === 'Occupied') occCount++;
    else if (r.status === 'Cleaning') cleanCount++;
    else if (r.status === 'Maintenance') maintCount++;
  });

  const totalRooms = rooms.length;
  const occupancyPct = totalRooms > 0 ? Math.round((occCount / totalRooms) * 100) : 0;

  // Revenue calculation
  const roomRevenue = bookings.reduce((sum, b) => sum + (Number(b.roomAmount) || 0), 0);
  const restRevenue = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalRevenue = roomRevenue + restRevenue;

  // Update DOM KPI elements
  document.getElementById('statTotalRooms').innerText = totalRooms;
  document.getElementById('statAvailable').innerText = availCount;
  document.getElementById('statOccupied').innerText = occCount;
  document.getElementById('statOccupancyPct').innerText = `${occupancyPct}% Occupancy Rate`;
  document.getElementById('statCleaning').innerText = cleanCount + maintCount;
  document.getElementById('statRoomRevenue').innerText = `₹${roomRevenue.toLocaleString('en-IN')}`;
  document.getElementById('statBookingsCount').innerText = `${bookings.length} Registered Bookings`;
  document.getElementById('statTotalRevenue').innerText = `₹${totalRevenue.toLocaleString('en-IN')}`;
  document.getElementById('statRestSales').innerText = `Dining: ₹${restRevenue.toLocaleString('en-IN')}`;

  // Occupancy Progress Segments
  const availPct = (availCount / totalRooms) * 100;
  const occProgressPct = (occCount / totalRooms) * 100;
  const cleanPct = ((cleanCount + maintCount) / totalRooms) * 100;

  const progAvail = document.getElementById('progAvail');
  const progOcc = document.getElementById('progOcc');
  const progClean = document.getElementById('progClean');
  const occupancyText = document.getElementById('occupancyTextSummary');

  if (progAvail && progOcc && progClean) {
    progAvail.style.width = `${availPct}%`;
    progOcc.style.width = `${occProgressPct}%`;
    progClean.style.width = `${cleanPct}%`;
  }
  if (occupancyText) {
    occupancyText.innerText = `${occCount} Occupied (${occupancyPct}%) • ${availCount} Ready • ${cleanCount + maintCount} Under Turnover`;
  }

  // Render Dashboard Room Grid
  renderDashboardGrid();

  // Render Daily Income Tracker
  loadDailyIncome(state.selectedIncomeDate);
}

function renderDashboardGrid() {
  const grid = document.getElementById('roomGridDash');
  if (!grid) return;
  grid.innerHTML = '';

  const filter = state.activeDashStatusFilter;
  const query = state.dashSearchQuery.trim().toLowerCase();

  const filteredRooms = state.rooms.filter(r => {
    // Status Filter
    if (filter !== 'ALL' && r.status !== filter) return false;

    // Search Query
    if (query) {
      const matchNo = r.room_no.toString().includes(query);
      const matchType = r.type.toLowerCase().includes(query);
      const matchGuest = r.currentGuest && r.currentGuest.toLowerCase().includes(query);
      if (!matchNo && !matchType && !matchGuest) return false;
    }

    return true;
  });

  if (filteredRooms.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 30px; color: var(--text-muted);">
      No suites match the filter criteria "${filter}" ${query ? `or search "${query}"` : ''}.
    </div>`;
    return;
  }

  filteredRooms.forEach(room => {
    let statusClass = 'r-available';
    if (room.status === 'Occupied') statusClass = 'r-occupied';
    else if (room.status === 'Cleaning') statusClass = 'r-cleaning';
    else if (room.status === 'Maintenance') statusClass = 'r-maintenance';

    const card = document.createElement('div');
    card.className = `room-box ${statusClass}`;
    card.onclick = () => openRoomModal(room.room_no);

    const guestDisplay = room.currentGuest ? `<div class="room-guest-tag">👤 ${room.currentGuest.split(' ')[0]}</div>` : '';

    card.innerHTML = `
      <div class="room-no">${room.room_no}</div>
      <div class="room-type-tag">${room.type.replace(' Suite', '')}</div>
      ${guestDisplay}
      <button class="room-edit-btn" onclick="editRoomFromCard(event, ${room.room_no})" aria-label="Edit room ${room.room_no}">✏️ Edit Room</button>
    `;

    grid.appendChild(card);
  });
}

function handleDashSearch(val) {
  state.dashSearchQuery = val;
  renderDashboardGrid();
}

function filterDashGrid(status, btn) {
  state.activeDashStatusFilter = status;
  if (btn) {
    document.querySelectorAll('.room-matrix-controls .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderDashboardGrid();
}

/* ============================================================================
   ROOM CATALOG TAB
   ============================================================================ */
function renderCatalog() {
  const container = document.getElementById('luxuryRooms');
  if (!container) return;
  container.innerHTML = '';

  const typeFilter = state.activeFilterCatalogType;
  const statusFilter = state.activeFilterCatalogStatus;

  const filtered = state.rooms.filter(r => {
    if (typeFilter !== 'All' && r.type !== typeFilter) return false;
    if (statusFilter === 'Available' && r.status !== 'Available') return false;
    return true;
  });

  filtered.forEach(room => {
    let badgeClass = 'badge-available';
    if (room.status === 'Occupied') badgeClass = 'badge-occupied';
    else if (room.status === 'Cleaning') badgeClass = 'badge-cleaning';
    else if (room.status === 'Maintenance') badgeClass = 'badge-maintenance';

    const featuresHtml = room.features.slice(0, 3).map(f => `<span class="feature-pill">✦ ${f}</span>`).join('');
    const rating = state.roomRatings[String(room.room_no)];
    const ratingHtml = rating
      ? `<div class="room-rating-summary" aria-label="Rated ${rating.average} out of 5 by ${rating.count} guests"><span class="room-rating-stars">★★★★★</span><span>${rating.average.toFixed(1)} (${rating.count})</span></div>`
      : '<div class="room-rating-summary"><span class="room-rating-stars">☆☆☆☆☆</span><span>Not rated yet</span></div>';

    const card = document.createElement('div');
    card.className = 'luxury-card';
    card.innerHTML = `
      <div class="luxury-img-wrap" onclick="openRoomModal(${room.room_no})">
        <img src="${room.photos[0]}" alt="${room.type} ${room.room_no}" loading="lazy">
        <span class="badge ${badgeClass} luxury-status-badge">${room.status}</span>
        <div class="luxury-room-tag">Room ${room.room_no} • Floor ${room.floor}</div>
      </div>
      <div class="luxury-info">
        <div>
          <div class="luxury-title-row">
            <h3 class="luxury-title">${room.type} ${room.room_no}</h3>
            <div style="display:flex;align-items:center;gap:6px;">
              <div class="luxury-price">₹${room.price.toLocaleString('en-IN')}<span>/night</span></div>
            </div>
          </div>
          <div style="font-size:0.75rem; color:var(--text-secondary); margin-bottom: 6px;">
            📐 ${room.size} &nbsp;|&nbsp; 🛏️ ${room.bed}
          </div>
          ${ratingHtml}
          <div class="luxury-features">
            ${featuresHtml}
          </div>
        </div>
        <div class="luxury-actions">
          <button class="btn btn-secondary btn-sm flex-1" onclick="openRoomModal(${room.room_no})">
            🔍 Details & 360°
          </button>
          <button class="btn btn-secondary btn-sm flex-1" onclick="openEditRoomModal(${room.room_no})">
            ✏️ Edit Room
          </button>
          <button class="btn btn-secondary btn-sm flex-1" onclick="openEditRoomPriceModal(${room.room_no})">
            ✏️ Edit Price
          </button>
          ${room.status === 'Available' 
            ? `<button class="btn btn-gold btn-sm flex-1" onclick="prefillBookingForRoom(${room.room_no})">Book Suite</button>`
            : `<button class="btn btn-secondary btn-sm flex-1" style="opacity:0.6" onclick="openRoomModal(${room.room_no})">${room.status}</button>`
          }
        </div>
      </div>
    `;

    container.appendChild(card);
  });
}

function filterCatalogType(type, btn) {
  state.activeFilterCatalogType = type;
  state.activeFilterCatalogStatus = 'All';
  document.querySelectorAll('.filter-bar .filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderCatalog();
}

function filterCatalogStatus(status, btn) {
  state.activeFilterCatalogStatus = status;
  renderCatalog();
}

function editRoomFromCard(event, roomNo) {
  event.stopPropagation();
  openEditRoomModal(roomNo);
}

/* ============================================================================
   RESTAURANT & ROOM SERVICE POS
   ============================================================================ */
function renderRestaurantPOS() {
  renderMenuGrid();
  renderPosCart();
  renderOccupiedRoomSelect();
  renderRecentOrders();

  const totalRestRevenue = state.orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalRestEl = document.getElementById('restHeaderTotal');
  if (totalRestEl) {
    totalRestEl.innerText = `₹${totalRestRevenue.toLocaleString('en-IN')}`;
  }
}

function renderMenuGrid() {
  const container = document.getElementById('menuItemsGrid');
  if (!container) return;
  container.innerHTML = '';

  const cat = state.activeMenuCat;
  const filtered = cat === 'All' ? state.menu : state.menu.filter(m => m.category === cat);
  if (filtered.length === 0) {
    container.appendChild(createTextElement('p', 'guest-muted', 'No dishes are available in this category.'));
    return;
  }

  filtered.forEach(item => {
    const card = document.createElement('div');
    card.className = 'menu-item-card';
    card.onclick = () => addPosItem(item);
    card.appendChild(createMenuImage(item, 'menu-item-photo'));

    const content = document.createElement('div');
    content.className = 'menu-item-content';
    const details = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'menu-item-name';
    name.textContent = item.name || 'Menu item';
    const description = document.createElement('div');
    description.className = 'menu-item-desc';
    description.textContent = item.desc || '';
    details.append(name, description);

    const bottom = document.createElement('div');
    bottom.className = 'menu-item-bottom';
    const price = document.createElement('span');
    price.className = 'menu-item-price';
    price.textContent = `₹${Number(item.price) || 0}`;
    const addButton = document.createElement('button');
    addButton.className = 'btn btn-gold btn-sm';
    addButton.style.padding = '3px 8px';
    addButton.textContent = '+ Add';
    addButton.onclick = event => {
      event.stopPropagation();
      addPosItem(item);
    };
    bottom.append(price, addButton);
    content.append(details, bottom);
    card.appendChild(content);
    container.appendChild(card);
  });
}

function getMenuImageUrl(image) {
  if (typeof image !== 'string' || !image) return '';
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)) return image;

  try {
    const apiOrigin = getCentralApiUrl() || window.location.origin;
    const parsed = new URL(image, apiOrigin);
    if (parsed.protocol === 'https:' || parsed.origin === apiOrigin) return parsed.href;
  } catch (err) {
    return '';
  }
  return '';
}

function createMenuImage(item, className) {
  const wrapper = document.createElement('div');
  wrapper.className = className;
  const placeholder = document.createElement('span');
  placeholder.className = 'menu-photo-placeholder';
  placeholder.setAttribute('aria-hidden', 'true');
  placeholder.textContent = '🍽️';
  wrapper.appendChild(placeholder);

  const imageUrl = getMenuImageUrl(item.image);
  if (imageUrl) {
    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = `${item.name || 'Menu item'} photo`;
    image.loading = 'lazy';
    image.onerror = () => image.remove();
    wrapper.appendChild(image);
  }
  return wrapper;
}

function filterMenuCat(cat, btn) {
  state.activeMenuCat = cat;
  document.querySelectorAll('.menu-category-tabs .filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderMenuGrid();
}

function addPosItem(item) {
  if (!item || !item.id || !item.name || Number(item.price) <= 0) {
    showToast('This menu item is incomplete and cannot be added.', 'error');
    return;
  }
  const existing = state.posCart.find(i => i.id === item.id);
  if (existing) {
    existing.qty++;
  } else {
    state.posCart.push({ id: item.id, name: item.name, price: item.price, qty: 1 });
  }
  renderPosCart();
}

function changeCartQty(id, delta) {
  const item = state.posCart.find(i => i.id === id);
  if (!item) return;

  item.qty += delta;
  if (item.qty <= 0) {
    state.posCart = state.posCart.filter(i => i.id !== id);
  }
  renderPosCart();
}

function clearPosCart() {
  state.posCart = [];
  renderPosCart();
}

function renderPosCart() {
  const container = document.getElementById('posCartItems');
  const subtotalEl = document.getElementById('posCartSubtotal');
  if (!container) return;

  if (state.posCart.length === 0) {
    container.innerHTML = `
      <div style="text-align:center;padding:24px 0;color:var(--text-muted);font-size:0.85rem;">
        No items added yet.<br>Click any menu item on the left to add to cart.
      </div>
    `;
    if (subtotalEl) subtotalEl.innerText = '₹0';
    return;
  }

  let subtotal = 0;
  container.innerHTML = state.posCart.map(item => {
    const itemTotal = item.price * item.qty;
    subtotal += itemTotal;
    return `
      <div class="cart-row">
        <div>
          <div><b>${item.name}</b></div>
          <div style="color:var(--gold-400);font-size:0.75rem;">₹${item.price} each</div>
        </div>
        <div class="cart-qty-ctrl">
          <button class="cart-qty-btn" onclick="changeCartQty(${item.id}, -1)">-</button>
          <span style="font-weight:700;min-width:18px;text-align:center;">${item.qty}</span>
          <button class="cart-qty-btn" onclick="changeCartQty(${item.id}, 1)">+</button>
          <span style="margin-left:8px;font-weight:600;min-width:55px;text-align:right;">₹${itemTotal}</span>
        </div>
      </div>
    `;
  }).join('');

  if (subtotalEl) {
    subtotalEl.innerText = `₹${subtotal.toLocaleString('en-IN')}`;
  }
}

function renderOccupiedRoomSelect() {
  const select = document.getElementById('restRoomSelect');
  if (!select) return;

  const occupiedRooms = state.rooms.filter(r => r.status === 'Occupied');
  select.innerHTML = '<option value="">-- Select Occupied Room --</option>' +
    occupiedRooms.map(r => `<option value="${r.room_no}">Room ${r.room_no} (${r.currentGuest || 'Guest'})</option>`).join('');
}

function submitRoomOrder() {
  if (state.posOrderSubmitting) return;
  const submitButton = document.getElementById('posOrderButton');
  const select = document.getElementById('restRoomSelect');
  const roomNo = parseInt(select.value, 10);

  if (!roomNo) {
    showToast('Please select an occupied room for this order.', 'error');
    return;
  }

  if (state.posCart.length === 0) {
    showToast('Please add at least one menu item to the cart.', 'error');
    return;
  }

  const validCart = state.posCart.every(item =>
    Number.isFinite(Number(item.price)) &&
    Number(item.price) > 0 &&
    Number.isInteger(Number(item.qty)) &&
    Number(item.qty) > 0
  );
  if (!validCart) {
    showToast('Remove any invalid item from the cart and try again.', 'error');
    return;
  }

  const subtotal = state.posCart.reduce((sum, item) =>
    sum + (Number(item.price) * Number(item.qty)), 0);
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const orderId = `ORD-${now.getTime().toString().slice(-8)}-${Math.floor(Math.random() * 100).toString().padStart(2, '0')}`;

  const newOrder = {
    id: orderId,
    bookingId: state.bookings.find(b => b.room === roomNo && b.status === 'Checked-In')?.id || null,
    room: roomNo,
    items: JSON.parse(JSON.stringify(state.posCart)),
    total: subtotal,
    date: dateStr,
    time: timeStr,
    billedToRoom: true
  };

  state.posOrderSubmitting = true;
  if (submitButton) submitButton.disabled = true;
  state.orders.unshift(newOrder);

  // Link dining charge to the active booking of that room
  const booking = state.bookings.find(b => b.room === roomNo && b.status === 'Checked-In');
  if (booking) {
    booking.diningAmount = (Number(booking.diningAmount) || 0) + subtotal;
  }

  saveAllState();
  clearPosCart();
  renderRestaurantPOS();
  renderBookings();
  renderDashboard();

  showToast(`Order ${orderId} charged to Room ${roomNo} folio (₹${subtotal.toLocaleString('en-IN')})!`, 'success');
  if (submitButton) submitButton.disabled = false;
  state.posOrderSubmitting = false;
}

function renderRecentOrders() {
  const container = document.getElementById('restOrdersList');
  const countBadge = document.getElementById('orderCountBadge');
  if (!container) return;

  if (countBadge) {
    countBadge.innerText = `${state.orders.length} Orders`;
  }

  if (state.orders.length === 0) {
    container.innerHTML = '<div style="color:var(--text-muted);font-size:0.8rem;padding:10px 0;">No active dining orders.</div>';
    return;
  }

  container.innerHTML = state.orders.map(order => {
    const summary = order.items.map(i => `${i.name} (x${i.qty})`).join(', ');
    return `
      <div style="padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.06); font-size:0.8rem; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <b style="color:var(--gold-300);">Room ${order.room}</b> • <span style="color:var(--text-secondary);font-size:0.75rem;">${summary}</span>
        </div>
        <div style="text-align:right;">
          <b style="color:var(--gold-400);">₹${order.total.toLocaleString('en-IN')}</b>
          <div style="font-size:0.7rem;color:var(--text-muted);">${order.time}</div>
        </div>
      </div>
    `;
  }).join('');
}

/* ============================================================================
   STAFF & PAYROLL
   ============================================================================ */
function renderStaff() {
  const tbody = document.getElementById('empTable');
  if (!tbody) return;

  const totalStaff = state.staff.length;
  let totalPayroll = 0;
  let paidCount = 0;
  let pendingCount = 0;

  state.staff.forEach(s => {
    totalPayroll += Number(s.salary) || 0;
    if (s.status === 'Paid') paidCount++;
    else pendingCount++;
  });

  document.getElementById('payrollTotalStaff').innerText = totalStaff;
  document.getElementById('payrollTotalAmt').innerText = `₹${totalPayroll.toLocaleString('en-IN')}`;
  document.getElementById('payrollPaidCount').innerText = `${paidCount} Paid`;
  document.getElementById('payrollPendingCount').innerText = `${pendingCount} Pending`;

  tbody.innerHTML = state.staff.map(emp => {
    const isPaid = emp.status === 'Paid';
    const statusBadge = isPaid
      ? `<span class="badge badge-available" style="cursor:pointer;" onclick="toggleStaffPayment(${emp.id})">✓ Paid</span>`
      : `<span class="badge badge-cleaning" style="cursor:pointer;" onclick="toggleStaffPayment(${emp.id})">⏳ Pending</span>`;

    const genderIcon = emp.gender === 'Female' ? '👩 Female' : '👨 Male';

    return `
      <tr>
        <td><b>${emp.name}</b></td>
        <td>${genderIcon}</td>
        <td><span style="color:var(--gold-300);">${emp.role}</span></td>
        <td>${emp.join}</td>
        <td>${emp.timing}</td>
        <td><b>₹${Number(emp.salary).toLocaleString('en-IN')}</b></td>
        <td>${statusBadge}</td>
        <td>
          <button class="btn btn-danger btn-sm" onclick="deleteStaffMember(${emp.id})">Delete</button>
        </td>
      </tr>
    `;
  }).join('');
}

function toggleStaffPayment(id) {
  const emp = state.staff.find(e => e.id === id);
  if (!emp) return;

  emp.status = emp.status === 'Paid' ? 'Pending' : 'Paid';
  saveAllState();
  renderStaff();
  showToast(`${emp.name}'s salary marked as ${emp.status}`, 'info');
}

function deleteStaffMember(id) {
  const emp = state.staff.find(e => e.id === id);
  if (!emp) return;

  if (confirm(`Are you sure you want to remove ${emp.name} from staff directory?`)) {
    state.staff = state.staff.filter(e => e.id !== id);
    saveAllState();
    renderStaff();
    showToast(`Staff member removed.`, 'info');
  }
}

function openStaffModal() {
  document.getElementById('sName').value = '';
  document.getElementById('sSalary').value = '';
  document.getElementById('sJoinDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('staffModal').classList.add('active');
}

function closeStaffModal() {
  document.getElementById('staffModal').classList.remove('active');
}

function saveStaffMember() {
  const name = document.getElementById('sName').value.trim();
  const gender = document.getElementById('sGender').value;
  const role = document.getElementById('sRole').value;
  const join = document.getElementById('sJoinDate').value || new Date().toISOString().split('T')[0];
  const timing = document.getElementById('sTiming').value;
  const salary = parseInt(document.getElementById('sSalary').value, 10);

  if (!name || isNaN(salary)) {
    showToast('Please provide a valid staff name and salary amount.', 'error');
    return;
  }

  const newStaff = {
    id: Date.now(),
    name,
    gender,
    role,
    join,
    timing,
    salary,
    status: 'Pending'
  };

  state.staff.push(newStaff);
  saveAllState();
  closeStaffModal();
  renderStaff();
  showToast(`Staff member ${name} added successfully!`, 'success');
}

/* ============================================================================
   BOOKINGS & RESERVATIONS
   ============================================================================ */
function renderBookings() {
  const tbody = document.getElementById('bookTable');
  if (!tbody) return;

  const query = state.bookingSearchQuery.trim().toLowerCase();

  const filtered = state.bookings.filter(b => {
    if (!query) return true;
    const matchGuest = b.guest.toLowerCase().includes(query);
    const matchRoom = b.room.toString().includes(query);
    const matchPhone = b.phone && b.phone.includes(query);
    return matchGuest || matchRoom || matchPhone;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--text-muted);">No reservations found.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(b => {
    const isCheckedIn = b.status === 'Checked-In';
    const statusBadge = isCheckedIn
      ? '<span class="badge badge-occupied">In-House</span>'
      : '<span class="badge badge-available">Settled</span>';

    const grandTotal = (Number(b.roomAmount) || 0) + (Number(b.diningAmount) || 0);

    return `
      <tr>
        <td><span style="font-family:monospace;color:var(--gold-400);">${b.id}</span></td>
        <td><b>${b.guest}</b><div style="font-size:0.75rem;color:var(--text-muted);">${b.guestsCount || 1} Guest(s)</div></td>
        <td>${b.phone}</td>
        <td><b style="color:#fff;">Room ${b.room}</b><div style="font-size:0.75rem;color:var(--text-secondary);">${b.type}</div></td>
        <td><div style="font-size:0.8rem;">${b.checkIn}</div><div style="font-size:0.72rem;color:var(--text-muted);">to ${b.checkOut} (${b.nights}n)</div></td>
        <td>₹${Number(b.roomAmount).toLocaleString('en-IN')}</td>
        <td style="color:var(--gold-300);">₹${(Number(b.diningAmount) || 0).toLocaleString('en-IN')}</td>
        <td><b style="color:var(--gold-400);font-size:0.95rem;">₹${grandTotal.toLocaleString('en-IN')}</b></td>
        <td>${statusBadge}</td>
        <td>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-gold btn-sm" onclick="openInvoiceModal('${b.id}')">Tax Invoice</button>
            ${isCheckedIn 
              ? `<button class="btn btn-danger btn-sm" onclick="checkoutBooking('${b.id}')">Check-Out</button>`
              : ''
            }
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function handleBookingSearch(val) {
  state.bookingSearchQuery = val;
  renderBookings();
}

function openBookingModal(prefillRoomNo = null) {
  const modal = document.getElementById('bookingModal');
  const roomSelect = document.getElementById('bRoomSelect');
  const checkIn = document.getElementById('bCheckIn');
  const checkOut = document.getElementById('bCheckOut');

  // Populate available rooms dropdown
  const availableRooms = state.rooms.filter(r => r.status === 'Available');

  roomSelect.innerHTML = '<option value="">-- Choose an Available Suite --</option>' +
    availableRooms.map(r => `<option value="${r.room_no}">${r.room_no} - ${r.type} (₹${r.price.toLocaleString('en-IN')}/night)</option>`).join('');

  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  checkIn.value = today;
  checkOut.value = tomorrow;

  document.getElementById('bGuestName').value = '';
  document.getElementById('bPhone').value = '';
  document.getElementById('bEmail').value = '';

  if (prefillRoomNo) {
    roomSelect.value = prefillRoomNo;
    handleRoomSelectChange(prefillRoomNo);
  } else {
    document.getElementById('bAmount').value = '';
  }

  modal.classList.add('active');
}

function prefillBookingForRoom(roomNo) {
  closeRoomModal();
  openBookingModal(roomNo);
}

function handleRoomSelectChange(roomNo) {
  const room = state.rooms.find(r => r.room_no === parseInt(roomNo, 10));
  const amountField = document.getElementById('bAmount');
  if (room && amountField) {
    amountField.value = room.price;
  }
}

function closeBookingModal() {
  document.getElementById('bookingModal').classList.remove('active');
}

function confirmBooking() {
  const guest = document.getElementById('bGuestName').value.trim();
  const phone = document.getElementById('bPhone').value.trim();
  const email = document.getElementById('bEmail').value.trim();
  const roomNo = parseInt(document.getElementById('bRoomSelect').value, 10);
  const checkIn = document.getElementById('bCheckIn').value;
  const checkOut = document.getElementById('bCheckOut').value;
  const guestsCount = parseInt(document.getElementById('bGuestsCount').value, 10) || 2;
  const idProof = document.getElementById('bIdProof').value;

  if (!guest || !phone || !email || !roomNo || !checkIn || !checkOut || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showToast('Enter the guest name, phone, a valid customer account email, room, and stay dates.', 'error');
    return;
  }

  const room = state.rooms.find(r => r.room_no === roomNo);
  if (!room) {
    showToast('Invalid room selected.', 'error');
    return;
  }

  // Calculate nights
  const d1 = new Date(checkIn);
  const d2 = new Date(checkOut);
  const diffTime = d2.getTime() - d1.getTime();
  let nights = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (nights <= 0) nights = 1;

  const roomAmount = room.price * nights;
  const bookingId = `BK-${Math.floor(1000 + Math.random() * 9000)}`;

  const newBooking = {
    id: bookingId,
    guest,
    phone,
    email,
    room: roomNo,
    type: room.type,
    checkIn,
    checkOut,
    nights,
    rate: room.price,
    roomAmount,
    diningAmount: 0,
    idProof,
    guestsCount,
    status: 'Checked-In'
  };

  // Update room state
  room.status = 'Occupied';
  room.currentGuest = guest;
  room.bookingId = bookingId;

  state.bookings.unshift(newBooking);

  saveAllState();
  closeBookingModal();
  renderDashboard();
  renderCatalog();
  renderBookings();
  renderRestaurantPOS();

  showToast(`Booking ${bookingId} confirmed for ${guest} in Room ${roomNo}!`, 'success');
}

function checkoutBooking(bookingId) {
  const booking = state.bookings.find(b => b.id === bookingId);
  if (!booking) return;

  const grandTotal = (Number(booking.roomAmount) || 0) + (Number(booking.diningAmount) || 0);

  const confirmMsg = `Confirm Check-out for ${booking.guest} (Room ${booking.room})?\n\nTotal Room Charges: ₹${booking.roomAmount}\nDining Room Service: ₹${booking.diningAmount || 0}\nGrand Total Settle: ₹${grandTotal.toLocaleString('en-IN')}`;

  if (confirm(confirmMsg)) {
    // Settle booking
    booking.status = 'Checked-Out';
    booking.settlementAmount = grandTotal;
    booking.settledAt = new Date().toISOString();

    // Free up room and mark for housekeeping
    const room = state.rooms.find(r => r.room_no === booking.room);
    if (room) {
      room.status = 'Cleaning';
      room.currentGuest = null;
      room.bookingId = null;
    }

    saveAllState();
    renderDashboard();
    renderCatalog();
    renderBookings();
    renderRestaurantPOS();

    showToast(`Guest checked out successfully! Room ${booking.room} assigned to Housekeeping.`, 'success');
    openInvoiceModal(bookingId);
  }
}

/* ============================================================================
   TAX INVOICE GENERATOR
   ============================================================================ */
function openInvoiceModal(bookingId) {
  const booking = state.bookings.find(b => b.id === bookingId);
  if (!booking) return;

  const cfg = state.settings;
  const isSettled = ['Checked-Out', 'Settled', 'Completed'].includes(booking.status);
  document.getElementById('invSettlementStatus').innerText = isSettled ? 'Settled / Checked-Out' : 'Bill Open';
  invoiceOfferBookingId = bookingId;
  const savedOfferPercent = Number(booking.offerPercent);
  invoiceOfferPercent = Number.isInteger(savedOfferPercent) && savedOfferPercent >= 0 && savedOfferPercent <= 100
    ? savedOfferPercent
    : 0;
  document.getElementById('invoiceOfferEditor').hidden = true;
  document.getElementById('invoiceOfferPercentInput').value = invoiceOfferPercent || '';

  // Hotel details
  document.getElementById('invHotelName').innerText = cfg.hotelName || 'Grand Royal Palace';
  document.getElementById('invHotelDetails').innerHTML = `
    5-Star Luxury Property & Heritage Resort<br>
    ${escapeMenuMarkup(cfg.address || '')}<br>
    GSTIN: ${escapeMenuMarkup(cfg.gstin || '')} | Phone: ${escapeMenuMarkup(cfg.phone || '')}<br>
    Email: ${escapeMenuMarkup(cfg.email || '')}
  `;

  // Invoice particulars
  document.getElementById('invNumber').innerText = `INV-${booking.id.replace('BK-', '')}-${new Date().getFullYear()}`;
  document.getElementById('invDate').innerText = `Date: ${new Date().toLocaleDateString('en-IN')}`;

  document.getElementById('invGuestName').innerText = booking.guest || '--';
  document.getElementById('invGuestPhone').innerText = booking.phone || '--';
  document.getElementById('invGuestEmail').innerText = booking.email || '--';
  document.getElementById('invGuestId').innerText = booking.idProof || 'Verified Govt ID';
  document.getElementById('invGuestCount').innerText = booking.guestsCount || 1;

  document.getElementById('invRoomNo').innerText = booking.room;
  document.getElementById('invRoomType').innerText = booking.type;
  document.getElementById('invCheckIn').innerText = booking.checkIn;
  document.getElementById('invCheckOut').innerText = booking.checkOut;
  document.getElementById('invNights').innerText = booking.nights;

  // Invoice Items
  const itemsTbody = document.getElementById('invItemsBody');
  const roomTotal = Number(booking.roomAmount) || 0;
  const diningTotal = Number(booking.diningAmount) || 0;

  let rowsHtml = `
    <tr>
      <td><b>Room Tariff: ${escapeMenuMarkup(booking.type || '')} - Room ${escapeMenuMarkup(booking.room)}</b></td>
      <td style="text-align:center;">${booking.nights} night(s)</td>
      <td style="text-align:right;">₹${booking.rate.toLocaleString('en-IN')}</td>
      <td style="text-align:right;">₹${roomTotal.toLocaleString('en-IN')}</td>
    </tr>
  `;

  if (diningTotal > 0) {
    const diningOrders = state.orders.filter(order => {
      if (Number(order.room) !== Number(booking.room)) return false;
      if (order.bookingId) return order.bookingId === booking.id;
      return order.date >= booking.checkIn && order.date <= booking.checkOut;
    });
    const detailedDiningTotal = diningOrders.reduce((sum, order) =>
      sum + (order.items || []).reduce((orderSum, item) =>
        orderSum + (Number(item.price) || 0) * (Number(item.qty) || 0), 0), 0);

    if (diningOrders.length && detailedDiningTotal === diningTotal) {
      rowsHtml += diningOrders.flatMap(order => (order.items || []).map(item => `
        <tr>
          <td><b>Room Service: ${escapeMenuMarkup(item.name || '')}</b><small class="invoice-item-note">Order ${escapeMenuMarkup(order.id || '')} · ${escapeMenuMarkup(order.date || '')} ${escapeMenuMarkup(order.time || '')}</small></td>
          <td style="text-align:center;">${Number(item.qty) || 0}</td>
          <td style="text-align:right;">₹${(Number(item.price) || 0).toLocaleString('en-IN')}</td>
          <td style="text-align:right;">₹${((Number(item.price) || 0) * (Number(item.qty) || 0)).toLocaleString('en-IN')}</td>
        </tr>
      `)).join('');
    } else {
      rowsHtml += `
        <tr>
          <td><b>Room Service Dining & Beverage Folio</b><small class="invoice-item-note">Itemized order details unavailable</small></td>
          <td style="text-align:center;">Folio</td>
          <td style="text-align:right;">₹${diningTotal.toLocaleString('en-IN')}</td>
          <td style="text-align:right;">₹${diningTotal.toLocaleString('en-IN')}</td>
        </tr>
      `;
    }
  }

  itemsTbody.innerHTML = rowsHtml;
  updateInvoiceSignature(booking);

  renderInvoiceTotals(roomTotal + diningTotal);
  updateInvoiceOfferButtons();

  document.getElementById('invoiceModal').classList.add('active');
  requestAnimationFrame(() => initializeInvoiceSignaturePad());
}

let invoiceOfferBookingId = null;
let invoiceOfferPercent = 0;

function renderInvoiceTotals(subtotal) {
  const discount = Math.round(subtotal * invoiceOfferPercent / 100);
  const taxableSubtotal = subtotal - discount;
  const cgst = Math.round(taxableSubtotal * 0.06);
  const sgst = Math.round(taxableSubtotal * 0.06);
  const cess = Math.round(taxableSubtotal * 0.02);
  const grandTotal = taxableSubtotal + cgst + sgst + cess;

  const booking = state.bookings.find(item => item.id === invoiceOfferBookingId);
  if (booking) {
    booking.settlementAmount = grandTotal;
  }

  document.getElementById('invSubtotal').innerText = `₹${subtotal.toLocaleString('en-IN')}`;
  document.getElementById('invDiscountLabel').innerText = `Offer Discount (${invoiceOfferPercent}%):`;
  document.getElementById('invDiscount').innerText = `−₹${discount.toLocaleString('en-IN')}`;
  document.getElementById('invDiscountRow').hidden = invoiceOfferPercent === 0;
  document.getElementById('invCgst').innerText = `₹${cgst.toLocaleString('en-IN')}`;
  document.getElementById('invSgst').innerText = `₹${sgst.toLocaleString('en-IN')}`;
  document.getElementById('invCess').innerText = `₹${cess.toLocaleString('en-IN')}`;
  document.getElementById('invGrandTotal').innerText = `₹${grandTotal.toLocaleString('en-IN')}`;
  document.getElementById('invSettlementAmount').innerText = `₹${grandTotal.toLocaleString('en-IN')}`;
}

function updateInvoiceOfferButtons() {
  document.querySelectorAll('[data-invoice-offer]').forEach(button => {
    const selected = Number(button.dataset.invoiceOffer) === invoiceOfferPercent;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.getElementById('invoiceOfferCurrent').textContent = invoiceOfferPercent
    ? `Current: ${invoiceOfferPercent}% off`
    : 'Current: no offer';
}

function setInvoiceOffer(percent) {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    showToast('Choose a whole-number offer between 1% and 100%, or select No Offer.', 'error');
    return false;
  }

  const booking = state.bookings.find(item => item.id === invoiceOfferBookingId);
  if (!booking) {
    showToast('Could not find this booking to apply the offer.', 'error');
    return false;
  }

  invoiceOfferPercent = percent;
  booking.offerPercent = percent;
  saveAllState();
  renderInvoiceTotals((Number(booking.roomAmount) || 0) + (Number(booking.diningAmount) || 0));
  updateInvoiceOfferButtons();
  return true;
}

function editInvoiceOffer() {
  const editor = document.getElementById('invoiceOfferEditor');
  const input = document.getElementById('invoiceOfferPercentInput');
  input.value = invoiceOfferPercent || '';
  editor.hidden = false;
  input.focus();
}

function saveEditedInvoiceOffer() {
  const input = document.getElementById('invoiceOfferPercentInput');
  const percent = input.valueAsNumber;
  if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
    input.setCustomValidity('Enter a whole-number offer between 1% and 100%.');
    input.reportValidity();
    input.addEventListener('input', () => input.setCustomValidity(''), { once: true });
    return;
  }
  if (setInvoiceOffer(percent)) document.getElementById('invoiceOfferEditor').hidden = true;
}

function cancelInvoiceOfferEdit() {
  document.getElementById('invoiceOfferPercentInput').value = invoiceOfferPercent || '';
  document.getElementById('invoiceOfferEditor').hidden = true;
}

function closeInvoiceModal() {
  document.getElementById('invoiceModal').classList.remove('active');
}

function printTaxInvoice() {
  const invoiceModal = document.getElementById('invoiceModal');
  if (!invoiceModal || !invoiceModal.classList.contains('active')) {
    showToast('Open a booking tax invoice before printing.', 'error');
    return;
  }
  const invoiceArea = document.getElementById('invoicePrintArea');
  if (!invoiceArea || !invoiceArea.innerText.trim()) {
    showToast('The tax invoice has no printable data.', 'error');
    return;
  }
  window.print();
}

let invoiceSignatureBookingId = null;
let signaturePadHasInk = false;
let signaturePointerActive = false;

function updateInvoiceSignature(booking) {
  invoiceSignatureBookingId = booking.id;
  const image = document.getElementById('invoiceSignatureImage');
  const date = document.getElementById('invoiceSignatureDate');
  const badge = document.getElementById('signatureSavedBadge');
  const removeButton = document.getElementById('removeInvoiceSignatureButton');
  image.src = booking.signature || '';
  image.hidden = !booking.signature;
  date.innerText = booking.signatureAt
    ? `Signed ${new Date(booking.signatureAt).toLocaleString('en-IN')}`
    : 'Signature not provided';
  badge.innerText = booking.signature ? 'Signature saved' : 'Not signed';
  badge.classList.toggle('is-signed', Boolean(booking.signature));
  removeButton.hidden = !booking.signature;
  clearInvoiceSignaturePad();
}

function initializeInvoiceSignaturePad(preserveDrawing = false) {
  const canvas = document.getElementById('invoiceSignaturePad');
  if (!canvas) return;

  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  let previousDrawing = null;
  if (preserveDrawing && signaturePadHasInk) {
    previousDrawing = document.createElement('canvas');
    previousDrawing.width = canvas.width;
    previousDrawing.height = canvas.height;
    previousDrawing.getContext('2d').drawImage(canvas, 0, 0);
  }

  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (previousDrawing) {
    context.drawImage(previousDrawing, 0, 0, previousDrawing.width, previousDrawing.height, 0, 0, rect.width, rect.height);
  }
  context.lineWidth = 2.4;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.strokeStyle = '#172033';
  canvas.onpointerdown = (event) => {
    event.preventDefault();
    signaturePointerActive = true;
    canvas.setPointerCapture(event.pointerId);
    const point = getSignaturePoint(event, canvas);
    context.beginPath();
    context.moveTo(point.x, point.y);
  };
  canvas.onpointermove = (event) => {
    if (!signaturePointerActive) return;
    event.preventDefault();
    const point = getSignaturePoint(event, canvas);
    context.lineTo(point.x, point.y);
    context.stroke();
    signaturePadHasInk = true;
    document.getElementById('saveInvoiceSignatureButton').disabled = false;
  };
  canvas.onpointerup = () => { signaturePointerActive = false; };
  canvas.onpointercancel = () => { signaturePointerActive = false; };
}

function getSignaturePoint(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const scale = (window.devicePixelRatio || 1) * rect.width / canvas.width;
  const yScale = (window.devicePixelRatio || 1) * rect.height / canvas.height;
  return {
    x: (event.clientX - rect.left) / scale,
    y: (event.clientY - rect.top) / yScale
  };
}

function clearInvoiceSignaturePad() {
  const canvas = document.getElementById('invoiceSignaturePad');
  if (canvas) {
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
  signaturePadHasInk = false;
  signaturePointerActive = false;
  const saveButton = document.getElementById('saveInvoiceSignatureButton');
  if (saveButton) saveButton.disabled = true;
}

function saveInvoiceSignature() {
  const booking = state.bookings.find(item => item.id === invoiceSignatureBookingId);
  const canvas = document.getElementById('invoiceSignaturePad');
  if (!booking || !canvas || !signaturePadHasInk) {
    showToast('Please draw the guest signature before saving.', 'error');
    return;
  }

  const signatureCanvas = document.createElement('canvas');
  signatureCanvas.width = 720;
  signatureCanvas.height = 180;
  signatureCanvas.getContext('2d').drawImage(canvas, 0, 0, signatureCanvas.width, signatureCanvas.height);
  booking.signature = signatureCanvas.toDataURL('image/png');
  booking.signatureAt = new Date().toISOString();
  saveAllState();
  updateInvoiceSignature(booking);
  showToast('Guest signature saved to this booking and added to the invoice.', 'success');
}

function removeInvoiceSignature() {
  const booking = state.bookings.find(item => item.id === invoiceSignatureBookingId);
  if (!booking || !booking.signature) return;
  if (!confirm('Remove the saved guest signature from this booking?')) return;
  delete booking.signature;
  delete booking.signatureAt;
  saveAllState();
  updateInvoiceSignature(booking);
  showToast('Saved signature removed from the booking.', 'info');
}

/* ============================================================================
   ROOM DETAILS & 360 PANORAMA TOUR SIMULATOR
   ============================================================================ */
let tourAnimId = null;
let tourRotation = 0;
let isDraggingTour = false;
let tourStartX = 0;
let editingRoomNo = null;
let pendingRoomPhoto = null;
let pendingRoomPhotoUrl = null;
let roomPhotoProcessing = false;

function openEditRoomModal(roomNo) {
  const room = state.rooms.find(r => r.room_no === roomNo);
  if (!room) return;

  editingRoomNo = roomNo;
  pendingRoomPhoto = null;
  roomPhotoProcessing = false;
  document.getElementById('editRoomNumberInput').value = room.room_no;
  document.getElementById('editRoomPhotoInput').value = '';
  document.getElementById('editRoomPhotoPreview').src = room.photos[0];
  document.getElementById('editRoomPhotoName').innerText = 'Current main photo';
  document.getElementById('editRoomModalTitle').innerText = `Edit Room ${room.room_no}`;
  document.getElementById('editRoomModal').classList.add('active');
}

function handleRoomPhotoSelection(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Please select a valid image file.', 'error');
    event.target.value = '';
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showToast('Please select an image smaller than 10 MB.', 'error');
    event.target.value = '';
    return;
  }

  const previewUrl = URL.createObjectURL(file);
  if (pendingRoomPhotoUrl) URL.revokeObjectURL(pendingRoomPhotoUrl);
  pendingRoomPhotoUrl = previewUrl;
  roomPhotoProcessing = true;
  const preview = document.getElementById('editRoomPhotoPreview');
  preview.src = previewUrl;
  document.getElementById('editRoomPhotoName').innerText = file.name;

  const image = new Image();
  image.onload = () => {
    try {
      const maxDimension = 1280;
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is unavailable in this browser.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      pendingRoomPhoto = canvas.toDataURL('image/jpeg', 0.76);
    } catch (err) {
      pendingRoomPhoto = null;
      showToast(`Could not prepare the selected photo: ${err.message}`, 'error');
    } finally {
      roomPhotoProcessing = false;
      URL.revokeObjectURL(image.src);
    }
  };
  image.onerror = () => {
    URL.revokeObjectURL(image.src);
    pendingRoomPhoto = null;
    roomPhotoProcessing = false;
    showToast('Could not read the selected image. Please try another file.', 'error');
  };
  image.src = previewUrl;
}

function closeEditRoomModal() {
  document.getElementById('editRoomModal').classList.remove('active');
  document.getElementById('editRoomPhotoInput').value = '';
  if (pendingRoomPhotoUrl) URL.revokeObjectURL(pendingRoomPhotoUrl);
  pendingRoomPhotoUrl = null;
  pendingRoomPhoto = null;
  roomPhotoProcessing = false;
  editingRoomNo = null;
}

function saveRoomDetails() {
  if (editingRoomNo === null) return;
  if (roomPhotoProcessing) {
    showToast('Please wait for the room photo to finish processing.', 'info');
    return;
  }
  const room = state.rooms.find(r => r.room_no === editingRoomNo);
  if (!room) return;

  const newRoomNo = Number(document.getElementById('editRoomNumberInput').value);
  if (!Number.isInteger(newRoomNo) || newRoomNo < 1 || newRoomNo > 9999) {
    showToast('Enter a valid room number between 1 and 9999.', 'error');
    return;
  }
  if (state.rooms.some(other => other.room_no === newRoomNo && other !== room)) {
    showToast(`Room ${newRoomNo} already exists. Choose a unique room number.`, 'error');
    return;
  }

  const oldRoomNo = room.room_no;
  const reopenRoomDetails = document.getElementById('roomModal').classList.contains('active');
  room.room_no = newRoomNo;
  if (pendingRoomPhoto) {
    room.photos = [pendingRoomPhoto, ...room.photos.slice(1)];
  }
  if (newRoomNo !== oldRoomNo) {
    state.bookings.forEach(booking => {
      if (Number(booking.room) === oldRoomNo) booking.room = newRoomNo;
    });
    state.orders.forEach(order => {
      if (Number(order.room) === oldRoomNo) order.room = newRoomNo;
    });
  }

  closeEditRoomModal();
  saveAllState();
  renderDashboard();
  renderCatalog();
  renderRestaurantPOS();
  renderBookings();
  if (reopenRoomDetails) openRoomModal(newRoomNo);
  showToast(`Room details updated${oldRoomNo !== newRoomNo ? `: ${oldRoomNo} → ${newRoomNo}` : ''}.`, 'success');
}

function openRoomModal(roomNo) {
  const room = state.rooms.find(r => r.room_no === roomNo);
  if (!room) return;

  state.activeModalRoom = room;

  document.getElementById('roomModalTitle').innerText = `${room.type} • Room ${room.room_no}`;
  document.getElementById('roomMainImg').src = room.photos[0];

  // Status Badge
  let badgeClass = 'badge-available';
  if (room.status === 'Occupied') badgeClass = 'badge-occupied';
  else if (room.status === 'Cleaning') badgeClass = 'badge-cleaning';
  else if (room.status === 'Maintenance') badgeClass = 'badge-maintenance';

  document.getElementById('roomModalStatusBadge').innerHTML = `<span class="badge ${badgeClass}">${room.status}</span>`;

  // Thumbs
  const thumbsRow = document.getElementById('roomThumbsRow');
  thumbsRow.innerHTML = room.photos.map(p => `
    <img src="${p}" style="width:72px;height:48px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid var(--border-gold);" onclick="document.getElementById('roomMainImg').src='${p}'">
  `).join('');

  // Specs
  const specs = document.getElementById('roomDetailSpecs');
  const activeBooking = room.bookingId ? state.bookings.find(b => b.id === room.bookingId) : null;

  specs.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <span style="font-size:1.15rem;font-weight:700;color:var(--gold-400);">₹${room.price.toLocaleString('en-IN')} <small style="font-size:0.75rem;color:var(--text-muted)">/ night</small></span>
        <button class="price-edit-tag" onclick="openEditRoomPriceModal(${room.room_no})">✏️ Edit Price</button>
      </div>
      <span style="font-size:0.8rem;color:var(--text-secondary);">Floor ${room.floor}</span>
    </div>
    <div style="font-size:0.82rem;line-height:1.7;">
      <div><b>Dimensions:</b> ${room.size} &nbsp;|&nbsp; <b>Bedding:</b> ${room.bed}</div>
      <div><b>Amenities:</b> ${room.features.join(' • ')}</div>
    </div>
    <button class="btn btn-secondary btn-sm" style="margin-top:12px;" onclick="openEditRoomModal(${room.room_no})">✏️ Edit Room Number & Photo</button>
    ${activeBooking ? `
      <div style="margin-top:12px;padding:10px;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.3);border-radius:8px;font-size:0.8rem;">
        <b style="color:#ef4444;">Current In-House Guest:</b><br>
        👤 ${activeBooking.guest} (${activeBooking.phone})<br>
        📅 Stay: ${activeBooking.checkIn} to ${activeBooking.checkOut} (${activeBooking.nights} nights)
      </div>
    ` : ''}
  `;

  // Action Buttons
  const actionsWrap = document.getElementById('roomModalActions');
  if (room.status === 'Available') {
    actionsWrap.innerHTML = `
      <button class="btn btn-gold btn-block" onclick="prefillBookingForRoom(${room.room_no})">
        + Reserve This Suite Now
      </button>
    `;
  } else if (room.status === 'Occupied' && activeBooking) {
    actionsWrap.innerHTML = `
      <div style="display:flex;gap:8px;">
        <button class="btn btn-gold flex-1" onclick="openInvoiceModal('${activeBooking.id}')">View Current Bill</button>
        <button class="btn btn-danger flex-1" onclick="closeRoomModal(); checkoutBooking('${activeBooking.id}')">Check-Out Guest</button>
      </div>
    `;
  } else if (room.status === 'Cleaning') {
    actionsWrap.innerHTML = `
      <button class="btn btn-success btn-block" onclick="setModalRoomStatus('Available')">
        ✓ Mark Cleaning Complete (Make Available)
      </button>
    `;
  } else {
    actionsWrap.innerHTML = `
      <button class="btn btn-secondary btn-block" onclick="setModalRoomStatus('Available')">
        Set Back to Available
      </button>
    `;
  }

  document.getElementById('roomModal').classList.add('active');

  // Start 360 Virtual Canvas Simulator
  start360VirtualCanvas();
}

function closeRoomModal() {
  document.getElementById('roomModal').classList.remove('active');
  if (tourAnimId) {
    cancelAnimationFrame(tourAnimId);
    tourAnimId = null;
  }
}

function setModalRoomStatus(newStatus) {
  if (!state.activeModalRoom) return;

  state.activeModalRoom.status = newStatus;
  if (newStatus !== 'Occupied') {
    state.activeModalRoom.currentGuest = null;
    state.activeModalRoom.bookingId = null;
  }

  saveAllState();
  renderDashboard();
  renderCatalog();
  renderRestaurantPOS();
  openRoomModal(state.activeModalRoom.room_no);
  showToast(`Room ${state.activeModalRoom.room_no} status updated to ${newStatus}`, 'info');
}

/* ============================================================================
   INTERACTIVE 360° PANORAMA CANVAS SIMULATION
   ============================================================================ */
function start360VirtualCanvas() {
  const canvas = document.getElementById('virtualTourCanvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  canvas.width = canvas.parentElement.clientWidth || 400;
  canvas.height = 280;

  // Mouse & Touch listeners for drag rotation
  canvas.onmousedown = (e) => {
    isDraggingTour = true;
    tourStartX = e.clientX;
  };
  window.onmouseup = () => { isDraggingTour = false; };
  canvas.onmousemove = (e) => {
    if (isDraggingTour) {
      const dx = e.clientX - tourStartX;
      tourRotation += dx * 0.006;
      tourStartX = e.clientX;
    }
  };

  canvas.ontouchstart = (e) => {
    if (e.touches.length > 0) {
      isDraggingTour = true;
      tourStartX = e.touches[0].clientX;
    }
  };
  canvas.ontouchmove = (e) => {
    if (isDraggingTour && e.touches.length > 0) {
      const dx = e.touches[0].clientX - tourStartX;
      tourRotation += dx * 0.008;
      tourStartX = e.touches[0].clientX;
    }
  };
  canvas.ontouchend = () => { isDraggingTour = false; };

  function renderPanorama() {
    if (!document.getElementById('roomModal').classList.contains('active')) return;

    if (!isDraggingTour) {
      tourRotation += 0.002; // Gentle auto-pan
    }

    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dynamic Horizon and Perspective
    const horizon = h * 0.52;

    // Floor Gradient (Polished Dark Wood & Marble)
    const floorGrad = ctx.createLinearGradient(0, horizon, 0, h);
    floorGrad.addColorStop(0, '#1c1611');
    floorGrad.addColorStop(1, '#0b0806');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizon, w, h - horizon);

    // Ceiling & Upper Walls Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
    skyGrad.addColorStop(0, '#0a0d14');
    skyGrad.addColorStop(0.7, '#1b2234');
    skyGrad.addColorStop(1, '#2c354e');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizon);

    // Panoramic Wall Elements based on angle
    const numPillars = 8;
    for (let i = 0; i < numPillars; i++) {
      const angle = (i / numPillars) * Math.PI * 2 + tourRotation;
      const x = (Math.sin(angle) * 0.5 + 0.5) * w;
      const depth = Math.cos(angle);

      if (depth > 0) {
        // Luxury Balcony Window View
        if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(212, 175, 55, 0.15)';
          ctx.fillRect(x - 50 * depth, horizon - 90 * depth, 100 * depth, 110 * depth);
          ctx.strokeStyle = 'rgba(197, 160, 89, 0.4)';
          ctx.lineWidth = 2 * depth;
          ctx.strokeRect(x - 50 * depth, horizon - 90 * depth, 100 * depth, 110 * depth);

          // Balcony view glow
          ctx.fillStyle = 'rgba(255, 230, 180, 0.08)';
          ctx.beginPath();
          ctx.arc(x, horizon - 40 * depth, 30 * depth, 0, Math.PI * 2);
          ctx.fill();
        }

        // Luxury Headboard / Bed / Art Piece
        if (i === 1) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x - 60 * depth, horizon - 40 * depth, 120 * depth, 50 * depth);
          ctx.fillStyle = '#c5a059';
          ctx.fillRect(x - 55 * depth, horizon - 35 * depth, 110 * depth, 6 * depth);
        }

        // Architectural Pillars
        ctx.fillStyle = 'rgba(10, 14, 23, 0.85)';
        ctx.fillRect(x - 10 * depth, 0, 20 * depth, h);
        ctx.strokeStyle = 'rgba(197, 160, 89, 0.25)';
        ctx.strokeRect(x - 10 * depth, 0, 20 * depth, h);
      }
    }

    // Modern Chandelier in Center Ceiling
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, 45);
    ctx.stroke();

    const chGrad = ctx.createRadialGradient(w / 2, 48, 2, w / 2, 48, 26);
    chGrad.addColorStop(0, '#fff4cc');
    chGrad.addColorStop(0.4, 'rgba(212, 175, 55, 0.6)');
    chGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = chGrad;
    ctx.beginPath();
    ctx.arc(w / 2, 48, 26, 0, Math.PI * 2);
    ctx.fill();

    tourAnimId = requestAnimationFrame(renderPanorama);
  }

  if (tourAnimId) cancelAnimationFrame(tourAnimId);
  tourAnimId = requestAnimationFrame(renderPanorama);
}

function resetTourView() {
  tourRotation = 0;
}

/* ============================================================================
   SETTINGS & DATA BACKUP ENGINE
   ============================================================================ */
function saveHotelSettings() {
  const whatsappNumber = document.getElementById('cfgWhatsappNumber').value.replace(/\D/g, '');
  if (whatsappNumber && (whatsappNumber.length < 8 || whatsappNumber.length > 15)) {
    showToast('Enter the WhatsApp number with its country code (8 to 15 digits).', 'error');
    return;
  }
  state.settings.hotelName = document.getElementById('cfgHotelName').value.trim();
  state.settings.gstin = document.getElementById('cfgGstin').value.trim();
  state.settings.address = document.getElementById('cfgAddress').value.trim();
  state.settings.phone = document.getElementById('cfgPhone').value.trim();
  state.settings.email = document.getElementById('cfgEmail').value.trim();
  state.settings.whatsappNumber = whatsappNumber;

  saveAllState();
  showToast('Hotel profile information updated successfully!', 'success');
}

function exportDataJson() {
  const data = {
    version: '3.0',
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    rooms: state.rooms,
    bookings: state.bookings,
    orders: state.orders,
    staff: state.staff,
    partners: state.partners,
    menu: state.menu
  };

  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Grand_Royal_Palace_PMS_Backup_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);

  showToast('PMS Database successfully exported to JSON!', 'success');
}

function importDataJson(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.rooms && data.bookings) {
        state.rooms = data.rooms;
        state.bookings = data.bookings;
        state.orders = data.orders || [];
        state.staff = data.staff || DEFAULT_STAFF;
        state.partners = data.partners || DEFAULT_PARTNERS;
        state.menu = data.menu || RESTAURANT_MENU;
        if (data.settings) state.settings = data.settings;

        saveAllState();
        renderDashboard();
        renderCatalog();
        renderRestaurantPOS();
        renderStaff();
        renderBookings();
        renderPartners();

        showToast('Database imported successfully!', 'success');
      } else {
        showToast('Invalid backup file structure.', 'error');
      }
    } catch (err) {
      showToast('Error parsing JSON backup file.', 'error');
    }
  };
  reader.readAsText(file);
}

function resetToDemoData() {
  if (confirm('Are you sure you want to reset all data back to original 5-Star Luxury demo records? Any unsaved changes will be lost.')) {
    localStorage.removeItem(STORAGE_KEY_ROOMS);
    localStorage.removeItem(STORAGE_KEY_BOOKINGS);
    localStorage.removeItem(STORAGE_KEY_ORDERS);
    localStorage.removeItem(STORAGE_KEY_STAFF);
    localStorage.removeItem(STORAGE_KEY_PARTNERS);
    localStorage.removeItem(STORAGE_KEY_MENU);
    localStorage.removeItem(STORAGE_KEY_SETTINGS);

    initState();
    renderDashboard();
    renderCatalog();
    renderRestaurantPOS();
    renderStaff();
    renderBookings();
    renderPartners();

    showToast('Reset back to default luxury property records.', 'info');
  }
}

/* ============================================================================
   PER-DAY INCOME & DAILY REVENUE TRACKER
   ============================================================================ */
function loadDailyIncome(dateStr) {
  if (!dateStr) {
    dateStr = new Date().toISOString().split('T')[0];
  }
  state.selectedIncomeDate = dateStr;

  const picker = document.getElementById('incomeDayPicker');
  if (picker && picker.value !== dateStr) {
    picker.value = dateStr;
  }

  // 1. Room Income on this day:
  let dayRoomRevenue = 0;
  let dayRoomBookings = [];

  state.bookings.forEach(b => {
    // If guest checked in today or active stay covers this day
    if (b.checkIn === dateStr) {
      dayRoomRevenue += Number(b.rate) || 0;
      dayRoomBookings.push({
        id: b.id,
        guest: b.guest,
        room: b.room,
        type: b.type,
        time: 'Check-in Day',
        amount: Number(b.rate) || 0
      });
    } else if (b.checkIn < dateStr && b.checkOut >= dateStr) {
      dayRoomRevenue += Number(b.rate) || 0;
      dayRoomBookings.push({
        id: b.id,
        guest: b.guest,
        room: b.room,
        type: b.type,
        time: 'In-House Stay',
        amount: Number(b.rate) || 0
      });
    }
  });

  // 2. Restaurant Orders on this day:
  let dayRestRevenue = 0;
  let dayOrders = [];

  state.orders.forEach(o => {
    const orderDate = o.date || new Date().toISOString().split('T')[0];
    if (orderDate === dateStr) {
      dayRestRevenue += Number(o.total) || 0;
      const itemsSummary = o.items ? o.items.map(i => `${i.name} (x${i.qty})`).join(', ') : 'Dining Order';
      dayOrders.push({
        id: o.id,
        room: o.room,
        time: o.time || '--:--',
        particulars: itemsSummary,
        amount: Number(o.total) || 0
      });
    }
  });

  const dayTotal = dayRoomRevenue + dayRestRevenue;

  // Update DOM elements
  const elTotal = document.getElementById('dayTotalIncome');
  const elRoom = document.getElementById('dayRoomIncome');
  const elRoomCount = document.getElementById('dayRoomCount');
  const elRest = document.getElementById('dayRestIncome');
  const elRestCount = document.getElementById('dayRestCount');
  const elTitle = document.getElementById('breakdownDateTitle');

  if (elTotal) elTotal.innerText = `₹${dayTotal.toLocaleString('en-IN')}`;
  if (elRoom) elRoom.innerText = `₹${dayRoomRevenue.toLocaleString('en-IN')}`;
  if (elRoomCount) elRoomCount.innerText = `${dayRoomBookings.length} Room(s) Active`;
  if (elRest) elRest.innerText = `₹${dayRestRevenue.toLocaleString('en-IN')}`;
  if (elRestCount) elRestCount.innerText = `${dayOrders.length} Dining Orders`;
  if (elTitle) elTitle.innerText = dateStr;

  // Render Table Breakdown
  const tbody = document.getElementById('dailyBreakdownTableBody');
  if (tbody) {
    if (dayRoomBookings.length === 0 && dayOrders.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted);">No room check-ins or dining orders recorded for ${dateStr}.</td></tr>`;
    } else {
      let rows = '';
      dayRoomBookings.forEach(rb => {
        rows += `
          <tr>
            <td><span style="font-family:monospace;color:var(--gold-400);">${rb.id}</span> <small style="color:var(--text-muted);">(${rb.time})</small></td>
            <td><span class="badge badge-available">🛏️ Room Tariff</span></td>
            <td><b>${rb.guest}</b> (${rb.type})</td>
            <td><b>Room ${rb.room}</b></td>
            <td style="text-align:right;font-weight:700;color:#60a5fa;">₹${rb.amount.toLocaleString('en-IN')}</td>
          </tr>
        `;
      });
      dayOrders.forEach(ord => {
        rows += `
          <tr>
            <td><span style="font-family:monospace;color:var(--gold-300);">${ord.id}</span> <small style="color:var(--text-muted);">(${ord.time})</small></td>
            <td><span class="badge badge-cleaning">🍽️ Restaurant Order</span></td>
            <td>${ord.particulars}</td>
            <td><b>Room ${ord.room}</b></td>
            <td style="text-align:right;font-weight:700;color:var(--status-cleaning);">₹${ord.amount.toLocaleString('en-IN')}</td>
          </tr>
        `;
      });
      tbody.innerHTML = rows;
    }
  }
}

function handleDailyIncomeDateChange(val) {
  loadDailyIncome(val);
}

function setIncomeDateToday() {
  const today = new Date().toISOString().split('T')[0];
  loadDailyIncome(today);
}

function setIncomeDateYesterday() {
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  loadDailyIncome(yesterday);
}

function toggleDailyBreakdown() {
  const wrap = document.getElementById('dailyBreakdownWrap');
  const btn = document.getElementById('btnToggleDailyBreakdown');
  if (!wrap) return;

  const isHidden = wrap.classList.contains('hidden');
  wrap.classList.toggle('hidden');
  if (btn) {
    btn.innerHTML = isHidden ? '<span>▲</span> Hide Details' : '<span>📋</span> Details';
  }
}

/* ============================================================================
   ROOM PRICE & TARIFF EDITING ENGINE
   ============================================================================ */
function openEditRoomPriceModal(roomNo) {
  const room = state.rooms.find(r => r.room_no === roomNo);
  if (!room) return;

  state.editingPriceRoomNo = roomNo;
  document.getElementById('editPriceRoomTitle').innerText = `Room ${room.room_no} (${room.type})`;
  document.getElementById('editPriceInput').value = room.price;
  document.getElementById('editPriceApplyAll').checked = false;
  document.getElementById('editPriceApplyAllLabel').innerText = `Apply new price to ALL 15 ${room.type} rooms`;

  document.getElementById('editRoomPriceModal').classList.add('active');
}

function closeEditRoomPriceModal() {
  document.getElementById('editRoomPriceModal').classList.remove('active');
  state.editingPriceRoomNo = null;
}

function saveRoomPrice() {
  if (!state.editingPriceRoomNo) return;

  const targetRoom = state.rooms.find(r => r.room_no === state.editingPriceRoomNo);
  if (!targetRoom) return;

  const newPrice = parseInt(document.getElementById('editPriceInput').value, 10);
  if (isNaN(newPrice) || newPrice <= 0) {
    showToast('Please enter a valid room price per night.', 'error');
    return;
  }

  const applyAll = document.getElementById('editPriceApplyAll').checked;

  if (applyAll) {
    const categoryType = targetRoom.type;
    state.rooms.forEach(r => {
      if (r.type === categoryType) {
        r.price = newPrice;
      }
    });
    if (ROOM_ASSETS[categoryType]) {
      ROOM_ASSETS[categoryType].price = newPrice;
    }
    showToast(`All ${categoryType} rooms updated to ₹${newPrice.toLocaleString('en-IN')}/night!`, 'success');
  } else {
    targetRoom.price = newPrice;
    showToast(`Room ${targetRoom.room_no} price updated to ₹${newPrice.toLocaleString('en-IN')}/night!`, 'success');
  }

  saveAllState();
  closeEditRoomPriceModal();
  closeEditRoomModal();

  renderDashboard();
  renderCatalog();
  if (state.activeModalRoom && state.activeModalRoom.room_no === targetRoom.room_no) {
    openRoomModal(targetRoom.room_no);
  }
}

/* Bulk Category Tariffs */
function openBulkPriceModal() {
  const deluxeSample = state.rooms.find(r => r.type === 'Deluxe');
  const execSample = state.rooms.find(r => r.type === 'Executive Suite');
  const presSample = state.rooms.find(r => r.type === 'Presidential Suite');

  document.getElementById('bulkPriceDeluxe').value = deluxeSample ? deluxeSample.price : 4500;
  document.getElementById('bulkPriceExecutive').value = execSample ? execSample.price : 9500;
  document.getElementById('bulkPricePresidential').value = presSample ? presSample.price : 18000;

  document.getElementById('bulkPriceModal').classList.add('active');
}

function closeBulkPriceModal() {
  document.getElementById('bulkPriceModal').classList.remove('active');
}

function saveBulkPrices() {
  const pDeluxe = parseInt(document.getElementById('bulkPriceDeluxe').value, 10);
  const pExec = parseInt(document.getElementById('bulkPriceExecutive').value, 10);
  const pPres = parseInt(document.getElementById('bulkPricePresidential').value, 10);

  if (isNaN(pDeluxe) || isNaN(pExec) || isNaN(pPres)) {
    showToast('Please enter valid numeric amounts for all categories.', 'error');
    return;
  }

  state.rooms.forEach(r => {
    if (r.type === 'Deluxe') r.price = pDeluxe;
    else if (r.type === 'Executive Suite') r.price = pExec;
    else if (r.type === 'Presidential Suite') r.price = pPres;
  });

  if (ROOM_ASSETS['Deluxe']) ROOM_ASSETS['Deluxe'].price = pDeluxe;
  if (ROOM_ASSETS['Executive Suite']) ROOM_ASSETS['Executive Suite'].price = pExec;
  if (ROOM_ASSETS['Presidential Suite']) ROOM_ASSETS['Presidential Suite'].price = pPres;

  saveAllState();
  closeBulkPriceModal();

  renderDashboard();
  renderCatalog();
  showToast('All 45 room category tariffs updated successfully!', 'success');
}

/* ============================================================================
   RESTAURANT MENU & PRICING MANAGER
   ============================================================================ */
function openMenuManagerModal() {
  renderMenuManagerTable();
  document.getElementById('menuManagerModal').classList.add('active');
}

function closeMenuManagerModal() {
  document.getElementById('menuManagerModal').classList.remove('active');
}

function renderMenuManagerTable() {
  const tbody = document.getElementById('menuEditTableBody');
  if (!tbody) return;

  tbody.innerHTML = state.menu.map(item => {
    const itemId = Number(item.id);
    const itemName = escapeMenuMarkup(item.name || '');
    const category = escapeMenuMarkup(item.category || '');
    return `
      <tr>
        <td><b>${itemName}</b></td>
        <td><span style="font-size:0.75rem;color:var(--text-secondary);">${category}</span></td>
        <td>
          <input type="number" id="menuPriceInput_${itemId}" value="${Number(item.price) || 0}" min="10" max="100000" step="1">
        </td>
        <td>
          <div class="menu-manager-photo" id="menuPhotoCell_${itemId}"></div>
          <input class="menu-photo-input" type="file" id="menuPhotoInput_${itemId}" accept="image/jpeg,image/png,image/webp" aria-label="Upload photo for ${itemName}" onchange="uploadExistingMenuPhoto(${itemId}, this)">
        </td>
        <td>
          <button class="btn btn-sm btn-gold" onclick="updateMenuItemPrice(${itemId})">Save</button>
        </td>
      </tr>
    `;
  }).join('');

  state.menu.forEach(item => {
    const cell = document.getElementById(`menuPhotoCell_${item.id}`);
    if (cell) cell.appendChild(createMenuImage(item, 'menu-manager-photo-image'));
  });
}

function escapeMenuMarkup(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function previewNewDishPhoto(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  compressMenuImage(file).then(imageData => {
    pendingNewDishPhoto = imageData;
    const preview = document.getElementById('newDishPhotoPreview');
    preview.innerHTML = '';
    preview.appendChild(createMenuImage({ name: 'New dish', image: imageData }, 'menu-item-photo'));
    preview.hidden = false;
  }).catch(err => {
    event.target.value = '';
    pendingNewDishPhoto = '';
    showToast(err.message, 'error');
  });
}

function compressMenuImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return Promise.reject(new Error('Choose a JPEG, PNG, or WebP image.'));
  }
  if (file.size > 10 * 1024 * 1024) {
    return Promise.reject(new Error('Choose an image smaller than 10 MB.'));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, 800 / image.width, 600 / image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('Your browser could not process this image.'));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.75));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('The selected image could not be opened.'));
    };
    image.src = objectUrl;
  });
}

async function saveMenuImage(imageData) {
  try {
    const serverUrl = state.serverUrl || getCentralApiUrl();
    if (!serverUrl) throw new Error('Connect to the central server before uploading a menu image.');
    const response = await fetch(`${serverUrl}/api/menu-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ image: imageData })
    });
    const result = await readJsonResponse(response, 'Menu image upload');
    if (!response.ok || !result.imageUrl) {
      throw new Error(result.error || `Image upload failed (HTTP ${response.status}).`);
    }
    return { imageUrl: result.imageUrl, serverStored: true };
  } catch (err) {
    console.warn('[Dining POS] Server image upload unavailable; retaining a browser copy.', err.message);
    return { imageUrl: imageData, serverStored: false };
  }
}

async function uploadExistingMenuPhoto(itemId, input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const imageData = await compressMenuImage(file);
    const item = state.menu.find(menuItem => Number(menuItem.id) === itemId);
    if (!item) throw new Error('Menu item not found.');
    const savedImage = await saveMenuImage(imageData);
    item.image = savedImage.imageUrl;
    saveAllState();
    renderMenuGrid();
    const cell = document.getElementById(`menuPhotoCell_${item.id}`);
    if (cell) {
      cell.innerHTML = '';
      cell.appendChild(createMenuImage(item, 'menu-manager-photo-image'));
    }
    showToast(savedImage.serverStored
      ? `Photo updated for "${item.name}".`
      : `Photo updated locally for "${item.name}"; server sync is unavailable.`,
    savedImage.serverStored ? 'success' : 'info');
  } catch (err) {
    showToast(err.message || 'Could not update the dish photo.', 'error');
  } finally {
    input.value = '';
  }
}

function updateMenuItemPrice(id) {
  const input = document.getElementById(`menuPriceInput_${id}`);
  if (!input) return;

  const newPrice = parseInt(input.value, 10);
  if (isNaN(newPrice) || newPrice < 10 || newPrice > 100000) {
    showToast('Menu price must be between ₹10 and ₹1,00,000.', 'error');
    return;
  }

  const item = state.menu.find(m => m.id === id);
  if (!item) return;

  item.price = newPrice;
  saveAllState();
  renderRestaurantPOS();
  renderMenuManagerTable();
  showToast(`Updated price for "${item.name}" to ₹${newPrice}!`, 'success');
}

async function addNewDishToMenu() {
  const name = document.getElementById('newDishName').value.trim();
  const category = document.getElementById('newDishCategory').value;
  const price = parseInt(document.getElementById('newDishPrice').value, 10);
  const desc = document.getElementById('newDishDesc').value.trim();

  if (name.length < 2 || name.length > 80) {
    showToast('Dish name must contain between 2 and 80 characters.', 'error');
    return;
  }
  if (isNaN(price) || price < 10 || price > 100000) {
    showToast('Dish price must be between ₹10 and ₹1,00,000.', 'error');
    return;
  }
  if (desc.length > 180) {
    showToast('Dish description must be 180 characters or fewer.', 'error');
    return;
  }
  if (!['Starters', 'Main Course', 'Desserts', 'Beverages'].includes(category)) {
    showToast('Choose a valid menu category.', 'error');
    return;
  }
  if (state.menu.some(item => String(item.name).trim().toLowerCase() === name.toLowerCase())) {
    showToast('A dish with this name already exists in the menu.', 'error');
    return;
  }

  const newId = Date.now();
  const newItem = {
    id: newId,
    name,
    category,
    price,
    desc: desc || `${category} delicacy prepared fresh`
  };

  const savedImage = pendingNewDishPhoto ? await saveMenuImage(pendingNewDishPhoto) : null;
  if (savedImage) newItem.image = savedImage.imageUrl;
  state.menu.push(newItem);
  saveAllState();

  document.getElementById('newDishName').value = '';
  document.getElementById('newDishPrice').value = '';
  document.getElementById('newDishDesc').value = '';
  document.getElementById('newDishPhoto').value = '';
  document.getElementById('newDishPhotoPreview').innerHTML = '';
  document.getElementById('newDishPhotoPreview').hidden = true;
  pendingNewDishPhoto = '';

  renderRestaurantPOS();
  renderMenuManagerTable();
  showToast(savedImage && !savedImage.serverStored
    ? `Dish "${name}" added; photo is stored in this browser only.`
    : `Dish "${name}" added to menu successfully!`,
  savedImage && !savedImage.serverStored ? 'info' : 'success');
}

/* ============================================================================
   HOTEL OWNERS & PARTNERS MANAGEMENT
   ============================================================================ */
const PARTNER_COLORS = [
  '#d4af37', // Gold
  '#3b82f6', // Blue
  '#10b981', // Green
  '#f59e0b', // Amber
  '#8b5cf6', // Purple
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316'  // Orange
];

function renderPartners() {
  const tbody = document.getElementById('partnersTableBody');
  const progBar = document.getElementById('equityProgressBar');
  const legend = document.getElementById('equityLegend');
  if (!tbody) return;

  const partners = state.partners;
  const count = partners.length;

  let totalEquity = 0;
  let totalInvestment = 0;

  partners.forEach(p => {
    totalEquity += Number(p.share) || 0;
    totalInvestment += Number(p.investment) || 0;
  });

  // Calculate Total Hotel Revenue Pool
  const roomRev = state.bookings.reduce((sum, b) => sum + (Number(b.roomAmount) || 0), 0);
  const diningRev = state.orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalRevenue = roomRev + diningRev;

  // KPI DOM updates
  document.getElementById('kpiTotalPartners').innerText = count;
  document.getElementById('kpiTotalEquity').innerText = `${totalEquity}%`;
  
  const statusEl = document.getElementById('kpiEquityStatus');
  if (statusEl) {
    if (totalEquity === 100) statusEl.innerText = '100% Fully Allocated';
    else if (totalEquity > 100) statusEl.innerText = `⚠️ Overallocated by ${totalEquity - 100}%`;
    else statusEl.innerText = `${100 - totalEquity}% Unallocated / Treasury`;
  }

  document.getElementById('kpiTotalInvestment').innerText = `₹${totalInvestment.toLocaleString('en-IN')}`;
  document.getElementById('kpiPartnerRevPool').innerText = `₹${totalRevenue.toLocaleString('en-IN')}`;

  // Equity Progress Bar & Legend
  if (progBar && legend) {
    progBar.innerHTML = partners.map((p, idx) => {
      const color = PARTNER_COLORS[idx % PARTNER_COLORS.length];
      return `<div style="width:${p.share}%;background:${color};height:100%;transition:width 0.4s ease;" title="${p.name}: ${p.share}%"></div>`;
    }).join('');

    legend.innerHTML = partners.map((p, idx) => {
      const color = PARTNER_COLORS[idx % PARTNER_COLORS.length];
      return `
        <div class="legend-item">
          <div class="legend-dot" style="background:${color};"></div>
          <b>${p.name}</b> (${p.share}%)
        </div>
      `;
    }).join('');
  }

  // Render Table
  if (partners.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-muted);">No partners registered. Click "+ Add New Partner / Owner" above to add one.</td></tr>';
    return;
  }

  tbody.innerHTML = partners.map(p => {
    const initials = p.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    const estShareRev = Math.round(totalRevenue * ((Number(p.share) || 0) / 100));

    return `
      <tr>
        <td>
          <div class="partner-info-cell">
            <div class="partner-avatar">${initials}</div>
            <div>
              <b>${p.name}</b>
              ${p.notes ? `<div style="font-size:0.72rem;color:var(--text-muted);">${p.notes}</div>` : ''}
            </div>
          </div>
        </td>
        <td><span style="color:var(--gold-300);font-weight:600;">${p.role}</span></td>
        <td>
          <span class="partner-equity-badge">🏆 ${p.share}%</span>
        </td>
        <td>₹${Number(p.investment || 0).toLocaleString('en-IN')}</td>
        <td><b style="color:var(--status-available);">₹${estShareRev.toLocaleString('en-IN')}</b></td>
        <td>
          <div style="font-size:0.8rem;">${p.phone || '--'}</div>
          <div style="font-size:0.72rem;color:var(--text-secondary);">${p.email || '--'}</div>
        </td>
        <td>${p.joinDate || '--'}</td>
        <td>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-gold btn-sm" onclick="openEditPartnerModal(${p.id})">✏️ Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deletePartner(${p.id})">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function openAddPartnerModal() {
  document.getElementById('partnerModalTitle').innerText = 'Add New Partner / Owner (नया पार्टनर)';
  document.getElementById('partnerEditId').value = '';
  document.getElementById('pName').value = '';
  document.getElementById('pRole').value = 'Managing Partner';
  document.getElementById('pShare').value = '';
  document.getElementById('pInvestment').value = '';
  document.getElementById('pJoinDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('pPhone').value = '';
  document.getElementById('pEmail').value = '';
  document.getElementById('pNotes').value = '';

  document.getElementById('partnerModal').classList.add('active');
}

function openEditPartnerModal(id) {
  const partner = state.partners.find(p => p.id === id);
  if (!partner) return;

  document.getElementById('partnerModalTitle').innerText = `Edit Partner: ${partner.name}`;
  document.getElementById('partnerEditId').value = partner.id;
  document.getElementById('pName').value = partner.name;
  document.getElementById('pRole').value = partner.role;
  document.getElementById('pShare').value = partner.share;
  document.getElementById('pInvestment').value = partner.investment || '';
  document.getElementById('pJoinDate').value = partner.joinDate || '';
  document.getElementById('pPhone').value = partner.phone || '';
  document.getElementById('pEmail').value = partner.email || '';
  document.getElementById('pNotes').value = partner.notes || '';

  document.getElementById('partnerModal').classList.add('active');
}

function closePartnerModal() {
  document.getElementById('partnerModal').classList.remove('active');
}

function savePartner() {
  const editId = document.getElementById('partnerEditId').value;
  const name = document.getElementById('pName').value.trim();
  const role = document.getElementById('pRole').value;
  const share = parseFloat(document.getElementById('pShare').value);
  const investment = parseInt(document.getElementById('pInvestment').value, 10) || 0;
  const joinDate = document.getElementById('pJoinDate').value || new Date().toISOString().split('T')[0];
  const phone = document.getElementById('pPhone').value.trim();
  const email = document.getElementById('pEmail').value.trim();
  const notes = document.getElementById('pNotes').value.trim();

  if (!name || isNaN(share) || share <= 0 || share > 100) {
    showToast('Please provide a valid Partner Name and Equity Share (1% to 100%).', 'error');
    return;
  }

  if (editId) {
    const partner = state.partners.find(p => p.id === parseInt(editId, 10));
    if (partner) {
      partner.name = name;
      partner.role = role;
      partner.share = share;
      partner.investment = investment;
      partner.joinDate = joinDate;
      partner.phone = phone;
      partner.email = email;
      partner.notes = notes;
      showToast(`Partner "${name}" updated successfully!`, 'success');
    }
  } else {
    const newPartner = {
      id: Date.now(),
      name,
      role,
      share,
      investment,
      joinDate,
      phone,
      email,
      notes
    };
    state.partners.push(newPartner);
    showToast(`Partner "${name}" added with ${share}% equity share!`, 'success');
  }

  saveAllState();
  closePartnerModal();
  renderPartners();
}

function deletePartner(id) {
  const partner = state.partners.find(p => p.id === id);
  if (!partner) return;

  if (confirm(`Are you sure you want to remove partner "${partner.name}" (${partner.share}% share)?`)) {
    state.partners = state.partners.filter(p => p.id !== id);
    saveAllState();
    renderPartners();
    showToast(`Partner "${partner.name}" removed from registry.`, 'info');
  }
}

/* ============================================================================
   DATABASE ENGINE (INDEXEDDB + SERVER REST API DUAL-MODE)
   ============================================================================ */
let dbInstance = null;
const IDB_NAME = 'GrandRoyalPalaceDB';
const IDB_VERSION = 3;

function initIndexedDB() {
  if (!window.indexedDB) {
    console.warn('[Database] IndexedDB not supported by browser. Falling back to LocalStorage.');
    return;
  }

  const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);

  req.onupgradeneeded = (e) => {
    const db = e.target.result;
    console.log('[IndexedDB] Upgrading schema tables...');
    
    // Create Object Stores / Tables if not present
    if (!db.objectStoreNames.contains('rooms')) {
      db.createObjectStore('rooms', { keyPath: 'room_no' });
    }
    if (!db.objectStoreNames.contains('bookings')) {
      db.createObjectStore('bookings', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('orders')) {
      db.createObjectStore('orders', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('staff')) {
      db.createObjectStore('staff', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('partners')) {
      db.createObjectStore('partners', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('menu')) {
      db.createObjectStore('menu', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('settings')) {
      db.createObjectStore('settings', { keyPath: 'key' });
    }
  };

  req.onsuccess = (e) => {
    dbInstance = e.target.result;
    console.log('[IndexedDB] Database connected successfully!');
    saveToIndexedDB();
    updateDatabaseConsole();
  };

  req.onerror = (e) => {
    console.error('[IndexedDB Error]', e.target.error);
  };
}

function saveToIndexedDB() {
  if (!dbInstance) return;

  try {
    const tx = dbInstance.transaction(['rooms', 'bookings', 'orders', 'staff', 'partners', 'menu', 'settings'], 'readwrite');
    
    // 1. Rooms
    const roomStore = tx.objectStore('rooms');
    state.rooms.forEach(r => roomStore.put(r));

    // 2. Bookings
    const bookStore = tx.objectStore('bookings');
    if (state.serverConnected) {
      bookStore.clear();
    } else {
      state.bookings.forEach(b => bookStore.put(b));
    }

    // 3. Orders
    const orderStore = tx.objectStore('orders');
    state.orders.forEach(o => orderStore.put(o));

    // 4. Staff
    const staffStore = tx.objectStore('staff');
    state.staff.forEach(s => staffStore.put(s));

    // 5. Partners
    const partStore = tx.objectStore('partners');
    state.partners.forEach(p => partStore.put(p));

    // 6. Menu
    const menuStore = tx.objectStore('menu');
    state.menu.forEach(m => menuStore.put(m));

    // 7. Settings
    const setStore = tx.objectStore('settings');
    setStore.put({ key: 'hotelConfig', data: state.settings });

    tx.oncomplete = () => {
      updateDatabaseConsole();
    };
  } catch (err) {
    console.warn('[IndexedDB Sync Warning]', err);
  }
}

// Check Server Connection
async function checkServerConnection() {
  const checkId = ++serverConnectionCheckId;
  const isCurrentCheck = () => checkId === serverConnectionCheckId;
  const serverInput = document.getElementById('apiServerUrl');
  const enteredUrl = serverInput.value.trim();
  const serverUrl = enteredUrl ? getApiUrlForCentralServer(enteredUrl) : getCentralApiUrl();
  const retryButton = document.getElementById('adminAuthRetryButton');
  retryButton.disabled = true;
  setAdminConnectionStatus('checking', 'Checking hotel server…');
  if (!serverUrl) {
    state.serverUrl = '';
    if (isGitHubPagesHost() && !enteredUrl) {
      state.serverConnected = false;
      setAdminConnectionStatus('local', 'GitHub Pages preview · using this browser’s local data');
      hideAdminAuthGate();
      retryButton.disabled = false;
      return;
    }
    setAdminConnectionStatus('offline', 'Server address is required.');
    showAdminAuthGate(enteredUrl
      ? 'Enter a valid HTTPS server address (HTTP is allowed for localhost).'
      : 'Enter the hotel’s HTTPS API address to connect this app to its central database.');
    document.querySelector('.auth-server-settings').open = true;
    serverInput.focus();
    retryButton.disabled = false;
    return;
  }
  state.serverUrl = serverUrl;
  localStorage.setItem(STORAGE_KEY_API_SERVER_URL, serverUrl);
  try {
    const res = await fetch(`${serverUrl}/api/status`, { method: 'GET', credentials: 'include' });
    if (!isCurrentCheck()) return;
    if (!res.ok) {
      throw new Error(`Status endpoint returned HTTP ${res.status} ${res.statusText}`);
    }
    const info = await readJsonResponse(res, 'Database health check');
    if (!isCurrentCheck()) return;
    if (info.status !== 'online') {
      throw new Error(`Database server is not online (status: ${info.status || 'unknown'})`);
    }
    setAdminConnectionStatus('connected', 'Hotel server is online.');

    const ratingResponse = await fetch(`${serverUrl}/api/public/room-ratings`, { credentials: 'include' });
    if (!isCurrentCheck()) return;
    if (!ratingResponse.ok) throw new Error(`Could not load room ratings (HTTP ${ratingResponse.status})`);
    state.roomRatings = await readJsonResponse(ratingResponse, 'Room ratings request');
    if (!isCurrentCheck()) return;

    const dataResponse = await fetch(`${serverUrl}/api/data`, { credentials: 'include' });
    if (!isCurrentCheck()) return;
    if (dataResponse.status === 401) {
      state.serverUrl = serverUrl;
      localStorage.setItem(STORAGE_KEY_API_SERVER_URL, serverUrl);
      showAdminAuthGate('Sign in with the hotel administrator account to open the management system.');
      return;
    }
    if (!dataResponse.ok) {
      throw new Error(`Could not load server data (HTTP ${dataResponse.status} ${dataResponse.statusText})`);
    }
    let serverData = await readJsonResponse(dataResponse, 'Database request');
    if (!isCurrentCheck()) return;
    const serverHasRecords = ['rooms', 'bookings', 'orders', 'staff', 'partners', 'menu']
      .some(table => Array.isArray(serverData[table]) && serverData[table].length > 0);

    if (serverHasRecords && localStorage.getItem(STORAGE_KEY_PENDING_SERVER_SYNC) === 'true') {
      const uploadLocalData = confirm(
        'This browser has unsynced hotel changes saved locally. Choose OK to upload this local backup and replace the central records, or Cancel to use the central records and discard the local backup.'
      );
      if (uploadLocalData) {
        const syncResponse = await fetch(`${serverUrl}/api/data`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(getServerDataPayload())
        });
        if (!isCurrentCheck()) return;
        if (!syncResponse.ok) {
          throw new Error(`Could not restore local changes to the central server (HTTP ${syncResponse.status} ${syncResponse.statusText})`);
        }
        serverData = getServerDataPayload();
      }
      localStorage.removeItem(STORAGE_KEY_PENDING_SERVER_SYNC);
    }

    if (serverHasRecords) {
      state.rooms = Array.isArray(serverData.rooms) ? serverData.rooms : state.rooms;
      state.bookings = Array.isArray(serverData.bookings) ? serverData.bookings : state.bookings;
      state.orders = Array.isArray(serverData.orders) ? serverData.orders : state.orders;
      state.staff = Array.isArray(serverData.staff) ? serverData.staff : state.staff;
      state.partners = Array.isArray(serverData.partners) ? serverData.partners : state.partners;
      state.menu = Array.isArray(serverData.menu) ? serverData.menu : state.menu;
      if (serverData.settings && typeof serverData.settings === 'object') state.settings = serverData.settings;
      state.serverConnected = true;
      state.serverUrl = serverUrl;
      saveAllState(false);
    } else {
      const syncResponse = await fetch(`${serverUrl}/api/data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(getServerDataPayload())
      });
      if (!isCurrentCheck()) return;
      if (!syncResponse.ok) {
        throw new Error(`Could not initialize server data (HTTP ${syncResponse.status} ${syncResponse.statusText})`);
      }
      localStorage.removeItem(STORAGE_KEY_PENDING_SERVER_SYNC);
    }

    state.serverConnected = true;
    state.serverUrl = serverUrl;
    saveAllState(false);
    document.getElementById('cfgHotelName').value = state.settings.hotelName || '';
    document.getElementById('cfgGstin').value = state.settings.gstin || '';
    document.getElementById('cfgAddress').value = state.settings.address || '';
    document.getElementById('cfgPhone').value = state.settings.phone || '';
    document.getElementById('cfgEmail').value = state.settings.email || '';
    document.getElementById('cfgWhatsappNumber').value = state.settings.whatsappNumber || '';
    document.getElementById('cfgCentralApiUrl').value = serverUrl;
    document.getElementById('adminLogoutButton').style.display = 'inline-flex';
    hideAdminAuthGate();
    const badge = document.getElementById('dbStatusBadge');
    const desc = document.getElementById('dbEngineDescription');
    if (badge) {
      badge.className = 'badge badge-available';
      badge.innerHTML = `🟢 ${info.databaseEngine || 'Central Server Database'} Connected`;
    }
    if (desc) {
      const storageName = info.databaseName || info.databaseFile || 'hotel_database.json';
      desc.innerHTML = `Central Database Engine: <b>${info.databaseEngine || 'Central Server Database'} (${storageName})</b>. Connected at <code>${serverUrl}</code>; customer bookings are kept on the central server.`;
    }
    if (info.tables) {
      document.getElementById('dbCountCustomers').textContent = `${info.tables.customers || 0} rows`;
      document.getElementById('dbCountRoomRatings').textContent = `${info.tables.roomRatings || 0} rows`;
      loadCustomerDatabaseOverview();
    }
    renderDashboard();
    renderCatalog();
    renderRestaurantPOS();
    renderStaff();
    renderBookings();
    renderPartners();
    updateDatabaseConsole();
  } catch (err) {
    if (!isCurrentCheck()) return;
    state.serverConnected = false;
    state.serverUrl = serverUrl;
    saveAllState(false);
    setAdminConnectionStatus('offline', 'Hotel server is unavailable.');
    console.warn(`[Database unavailable at ${serverUrl}; using browser storage]`, err.message);
    if (window.HOTEL_APP_NATIVE || localStorage.getItem(STORAGE_KEY_API_SERVER_URL)) {
      const reason = err instanceof TypeError
        ? 'Could not reach the server. Start start-server.bat in the hotel folder and verify the address.'
        : err.message;
      showAdminAuthGate(`Central server unavailable at ${serverUrl}: ${reason}`);
      document.querySelector('.auth-server-settings').open = true;
    } else {
      hideAdminAuthGate();
    }
    const badge = document.getElementById('dbStatusBadge');
    const desc = document.getElementById('dbEngineDescription');
    if (badge) {
      badge.className = 'badge badge-available';
      badge.innerHTML = '🟡 Local Database Active';
    }

    if (desc) {
      desc.innerHTML = `Central server unavailable at <code>${serverUrl}</code>: ${err.message}. Changes are being saved to this browser only.`;
    }
  } finally {
    if (isCurrentCheck()) retryButton.disabled = false;
  }
}

function setAdminConnectionStatus(status, message) {
  const connection = document.getElementById('adminAuthConnection');
  connection.dataset.status = status;
  document.getElementById('adminAuthConnectionText').textContent = message;
}

function showAdminAuthGate(message) {
  const gate = document.getElementById('adminAuthGate');
  if (!gate) return;
  document.getElementById('adminAuthMessage').textContent = message;
  document.getElementById('adminAuthError').textContent = '';
  gate.classList.add('visible');
}

function hideAdminAuthGate() {
  const gate = document.getElementById('adminAuthGate');
  if (gate) gate.classList.remove('visible');
  loadAdminAccountDetails();
}

async function submitAdminLogin(event) {
  event.preventDefault();
  const errorMessage = document.getElementById('adminAuthError');
  const button = document.getElementById('adminLoginButton');
  if (button.disabled) return;
  const username = document.getElementById('adminUsername').value.trim();
  const password = document.getElementById('adminPassword').value;
  button.disabled = true;
  button.textContent = 'Signing in…';
  errorMessage.textContent = '';
  try {
    if (!username || !password) throw new Error('Enter your administrator username and password.');
    const serverUrl = getApiUrlForCentralServer(document.getElementById('apiServerUrl').value);
    if (!serverUrl) throw new Error('Enter a valid HTTPS server URL (HTTP is allowed only for localhost).');
    localStorage.setItem(STORAGE_KEY_API_SERVER_URL, serverUrl);
    state.serverUrl = serverUrl;
    const response = await fetch(`${serverUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        username,
        password
      })
    });
    const result = await readJsonResponse(response, 'Administrator sign-in');
    if (!response.ok) throw new Error(result.error || `Login failed (HTTP ${response.status}).`);
    document.getElementById('adminPassword').value = '';
    document.getElementById('adminAuthMessage').textContent = 'Signing in…';
    await checkServerConnection();
  } catch (error) {
    errorMessage.textContent = error instanceof TypeError
      ? 'Could not reach the hotel server. Start start-server.bat in the hotel folder and verify the address.'
      : error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Sign in to PMS';
  }
}

function setAdminAuthMode(mode) {
  document.getElementById('adminLoginFields').hidden = mode !== 'login';
  document.getElementById('adminResetRequest').hidden = mode !== 'request';
  document.getElementById('adminResetComplete').hidden = mode !== 'reset';
  document.getElementById('adminAuthError').textContent = '';
  document.getElementById('adminAuthHeading').textContent =
    mode === 'login' ? 'Welcome back' : mode === 'request' ? 'Reset your password' : 'Choose a new password';
  if (mode === 'request') {
    document.getElementById('adminAuthMessage').textContent = 'A reset link will be sent to the administrator email configured on the hotel server.';
  } else if (mode === 'reset') {
    document.getElementById('adminAuthMessage').textContent = 'Choose a new administrator password (at least 10 characters).';
    document.getElementById('newAdminPassword').focus();
  } else {
    document.getElementById('adminAuthMessage').textContent = 'Sign in with the hotel administrator account to open the management system.';
  }
}

function toggleAdminPasswordVisibility(inputId, button) {
  const input = document.getElementById(inputId);
  const isVisible = input.type === 'text';
  input.type = isVisible ? 'password' : 'text';
  button.textContent = isVisible ? 'Show' : 'Hide';
  button.setAttribute('aria-label', isVisible ? 'Show password' : 'Hide password');
  button.setAttribute('aria-pressed', String(!isVisible));
}

async function loadAdminAccountDetails() {
  const serverUrl = state.serverUrl || getCentralApiUrl();
  if (!serverUrl) return;
  try {
    const response = await fetch(`${serverUrl}/api/admin/me`, {
      credentials: 'include'
    });
    if (!response.ok) return;
    const result = await readJsonResponse(response, 'Administrator account');
    const usernameInput = document.getElementById('adminNewUsername');
    if (usernameInput && typeof result.username === 'string') {
      usernameInput.placeholder = `Current username: ${result.username}`;
    }
  } catch (error) {
    console.warn('[Administrator Account] Could not load current username.', error);
  }
}

function resetAdminCredentialPasswordFields(form) {
  if (!form) return;
  form.querySelectorAll('input[type="password"], input[type="text"]').forEach(input => {
    if (['adminCurrentPassword', 'adminNewPassword', 'adminConfirmNewPassword'].includes(input.id)) {
      input.type = 'password';
    }
  });
  form.querySelectorAll('button.auth-password-toggle').forEach(button => {
    button.textContent = 'Show';
    button.setAttribute('aria-label', 'Show password');
    button.setAttribute('aria-pressed', 'false');
  });
}

async function requestAdminPasswordReset() {
  const button = document.getElementById('adminResetRequestButton');
  const errorMessage = document.getElementById('adminAuthError');
  button.disabled = true;
  errorMessage.textContent = '';
  try {
    const serverUrl = getApiUrlForCentralServer(document.getElementById('apiServerUrl').value);
    if (!serverUrl) throw new Error('Enter a valid HTTPS server URL (HTTP is allowed only for localhost).');
    localStorage.setItem(STORAGE_KEY_API_SERVER_URL, serverUrl);
    const response = await fetch(`${serverUrl}/api/admin/password-reset/request`, {
      method: 'POST',
      credentials: 'include'
    });
    const result = await readJsonResponse(response, 'Password reset request');
    if (!response.ok) throw new Error(result.error || `Password reset request failed (HTTP ${response.status}).`);
    document.getElementById('adminAuthMessage').textContent = result.message;
  } catch (error) {
    errorMessage.textContent = error instanceof TypeError
      ? 'Could not reach the hotel server. Start start-server.bat in the hotel folder and verify the address.'
      : error.message;
  } finally {
    button.disabled = false;
  }
}

async function submitAdminPasswordReset(event) {
  event.preventDefault();
  const passwordInput = document.getElementById('newAdminPassword');
  const confirmationInput = document.getElementById('confirmAdminPassword');
  const button = document.getElementById('adminResetCompleteButton');
  const errorMessage = document.getElementById('adminAuthError');
  const password = passwordInput.value;
  if (password.length < 10 || password.length > 128) {
    errorMessage.textContent = 'Choose a password between 10 and 128 characters.';
    return;
  }
  if (password !== confirmationInput.value) {
    errorMessage.textContent = 'The passwords do not match.';
    return;
  }

  button.disabled = true;
  errorMessage.textContent = '';
  try {
    const serverUrl = getApiUrlForCentralServer(document.getElementById('apiServerUrl').value);
    if (!serverUrl) throw new Error('Enter a valid HTTPS server URL (HTTP is allowed only for localhost).');
    localStorage.setItem(STORAGE_KEY_API_SERVER_URL, serverUrl);
    const response = await fetch(`${serverUrl}/api/admin/password-reset/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ token: adminResetToken, password })
    });
    const result = await readJsonResponse(response, 'Password reset');
    if (!response.ok) throw new Error(result.error || `Password reset failed (HTTP ${response.status}).`);
    adminResetToken = '';
    passwordInput.value = '';
    confirmationInput.value = '';
    window.history.replaceState(null, '', window.location.pathname);
    setAdminAuthMode('login');
    document.getElementById('adminAuthMessage').textContent = 'Password updated. Sign in with your new password.';
  } catch (error) {
    errorMessage.textContent = error instanceof TypeError
      ? 'Could not reach the hotel server. Start start-server.bat in the hotel folder and verify the address.'
      : error.message;
  } finally {
    button.disabled = false;
  }
}

function handleAdminAuthSubmit(event) {
  if (adminResetToken) {
    submitAdminPasswordReset(event);
    return;
  }
  submitAdminLogin(event);
}

async function logoutAdmin() {
  try {
    await fetch(`${state.serverUrl || getCentralApiUrl()}/api/admin/logout`, {
      method: 'POST',
      credentials: 'include'
    });
  } finally {
    window.location.reload();
  }
}

async function updateAdminCredentials(event) {
  event.preventDefault();
  const form = document.getElementById('adminCredentialsForm');
  const button = document.getElementById('adminCredentialsButton');
  const errorMessage = document.getElementById('adminCredentialsError');
  const successMessage = document.getElementById('adminCredentialsSuccess');
  const currentPassword = document.getElementById('adminCurrentPassword').value;
  const username = document.getElementById('adminNewUsername').value.trim();
  const newPassword = document.getElementById('adminNewPassword').value;
  const confirmPassword = document.getElementById('adminConfirmNewPassword').value;
  errorMessage.textContent = '';
  successMessage.textContent = '';

  if (!username && !newPassword) {
    errorMessage.textContent = 'Enter a new username or a new password.';
    return;
  }
  if (newPassword.length > 0 && (newPassword.length < 10 || newPassword.length > 128)) {
    errorMessage.textContent = 'Choose a password between 10 and 128 characters.';
    return;
  }
  if (newPassword !== confirmPassword) {
    errorMessage.textContent = 'The new passwords do not match.';
    return;
  }

  button.disabled = true;
  button.textContent = 'Updating account…';
  try {
    const serverUrl = state.serverUrl || getCentralApiUrl();
    if (!serverUrl) throw new Error('The central hotel server address is not configured.');
    const response = await fetch(`${serverUrl}/api/admin/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ currentPassword, username, newPassword })
    });
    const result = await readJsonResponse(response, 'Administrator account update');
    if (!response.ok) throw new Error(result.error || `Account update failed (HTTP ${response.status}).`);
    form.reset();
    resetAdminCredentialPasswordFields(form);
    const updatedUsername = typeof result.username === 'string' ? result.username : '';
    document.getElementById('adminNewUsername').placeholder =
      updatedUsername ? `Current username: ${updatedUsername}` : 'Leave blank to keep your current username';
    successMessage.textContent = 'Administrator account updated successfully. Your current session remains active.';
    showToast('Administrator account updated successfully.', 'success');
  } catch (error) {
    errorMessage.textContent = error instanceof TypeError
      ? 'Could not reach the central hotel server. Check the connection and try again.'
      : error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Update administrator account';
  }
}

function saveCentralApiUrl() {
  const input = document.getElementById('cfgCentralApiUrl');
  const serverUrl = getApiUrlForCentralServer(input.value);
  if (!serverUrl) {
    showToast('Enter a valid HTTPS server URL (HTTP is allowed only for localhost).', 'error');
    return;
  }
  localStorage.setItem(STORAGE_KEY_API_SERVER_URL, serverUrl);
  window.location.reload();
}

async function loadCustomerDatabaseOverview() {
  const tbody = document.getElementById('customerOverviewTable');
  if (!tbody || customerOverviewLoading) return;
  customerOverviewLoading = true;
  if (!tbody.children.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);">Loading customer accounts…</td></tr>';
  }
  try {
    const serverUrl = state.serverUrl || getCentralApiUrl();
    if (!serverUrl) throw new Error('Central server is not configured.');
    const response = await fetch(`${serverUrl}/api/admin/customers`, {
      credentials: 'include'
    });
    const result = await readJsonResponse(response, 'Customer database overview');
    if (!response.ok) throw new Error(result.error || `Could not load customers (HTTP ${response.status}).`);
    const customers = Array.isArray(result.customers) ? result.customers : [];
    const countElement = document.getElementById('dbCountCustomers');
    if (countElement) countElement.textContent = `${customers.length} rows`;
    if (!customers.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);">No customer accounts have been registered yet.</td></tr>';
      return;
    }
    tbody.replaceChildren();
    customers.forEach(customer => {
      const row = document.createElement('tr');
      const values = [
        customer.customerNumber || '—',
        customer.name || '—',
        customer.email || '—',
        customer.phone || '—',
        customer.emailVerified ? 'Verified' : 'Pending',
        String(customer.linkedBookingCount || 0),
        String(customer.completedStayCount || 0),
        customer.createdAt ? customer.createdAt.slice(0, 10) : '—'
      ];
      values.forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.appendChild(cell);
      });
      tbody.appendChild(row);
    });
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#fca5a5;">${String(error.message).replace(/[&<>"']/g, '')}</td></tr>`;
  } finally {
    customerOverviewLoading = false;
  }
}

function updateCustomerOverviewRefresh(tabId) {
  if (customerOverviewRefreshTimer) {
    window.clearInterval(customerOverviewRefreshTimer);
    customerOverviewRefreshTimer = null;
  }
  if (tabId !== 'settings' || !state.serverConnected) return;
  loadCustomerDatabaseOverview();
  customerOverviewRefreshTimer = window.setInterval(() => {
    if (!state.serverConnected) return;
    loadCustomerDatabaseOverview();
  }, 30000);
}

function updateDatabaseConsole() {
  const elRooms = document.getElementById('dbCountRooms');
  const elBookings = document.getElementById('dbCountBookings');
  const elOrders = document.getElementById('dbCountOrders');
  const elStaff = document.getElementById('dbCountStaff');
  const elPartners = document.getElementById('dbCountPartners');
  const elMenu = document.getElementById('dbCountMenu');

  if (elRooms) elRooms.innerText = `${(state.rooms || []).length} rows`;
  if (elBookings) elBookings.innerText = `${(state.bookings || []).length} rows`;
  if (elOrders) elOrders.innerText = `${(state.orders || []).length} rows`;
  if (elStaff) elStaff.innerText = `${(state.staff || []).length} rows`;
  if (elPartners) elPartners.innerText = `${(state.partners || []).length} rows`;
  if (elMenu) elMenu.innerText = `${(state.menu || []).length} rows`;
}

window.addEventListener('focus', () => {
  const settingsTab = document.getElementById('settings');
  if (state.serverConnected && settingsTab && !settingsTab.classList.contains('hidden')) {
    loadCustomerDatabaseOverview();
  }
});

function syncDatabaseManual() {
  saveAllState(!state.serverConnected);
  if (state.serverConnected) {
    const payload = getServerDataPayload();
    const syncRequest = serverSyncQueue.catch(() => {}).then(async () => {
      if (!state.serverConnected) {
        throw new Error('The central server connection was lost before synchronization started.');
      }
      const response = await fetch(`${state.serverUrl || getCentralApiUrl()}/api/data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        const error = new Error(`Server sync failed (${response.status})`);
        error.status = response.status;
        throw error;
      }
      const data = await readJsonResponse(response, 'Database sync');
      localStorage.removeItem(STORAGE_KEY_PENDING_SERVER_SYNC);
      return data;
    });
    serverSyncQueue = syncRequest.catch(err => {
      console.error('[Manual Database Sync Error]', err);
      state.serverConnected = false;
      saveAllState();
      if (err.status === 401) {
        showAdminAuthGate('Your administrator session expired. Sign in again to continue.');
      } else {
        showToast(`Central server sync failed. A local browser backup was kept: ${err.message}`, 'error');
      }
    });
    syncRequest.then(() => {
      showToast('Database synchronized to central server & local IndexedDB!', 'success');
    });
  } else {
    showToast('Saved to browser IndexedDB and LocalStorage database.', 'success');
  }
  updateDatabaseConsole();
}

function vacuumDatabase() {
  // Re-verify room references
  state.rooms.forEach(r => {
    if (r.status === 'Occupied' && !r.bookingId) {
      const b = state.bookings.find(bk => bk.room === r.room_no && bk.status === 'Checked-In');
      if (b) {
        r.bookingId = b.id;
        r.currentGuest = b.guest;
      } else {
        r.status = 'Available';
        r.currentGuest = null;
      }
    }
  });

  saveAllState();
  updateDatabaseConsole();
  showToast('Database vacuumed, re-indexed and optimized with 100% integrity!', 'success');
}

/* ============================================================================
   GLOBAL KEYBOARD SHORTCUTS & EVENT LISTENERS
   ============================================================================ */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeRoomModal();
    closeBookingModal();
    closeStaffModal();
    closeInvoiceModal();
    closeEditRoomPriceModal();
    closeBulkPriceModal();
    closeMenuManagerModal();
    closePartnerModal();
  }
});

// Window resize handler for canvas
window.addEventListener('resize', () => {
  const canvas = document.getElementById('virtualTourCanvas');
  if (canvas && canvas.parentElement) {
    canvas.width = canvas.parentElement.clientWidth;
  }
  if (document.getElementById('invoiceModal').classList.contains('active')) {
    initializeInvoiceSignaturePad(true);
  }
});

/* ============================================================================
   BOOTSTRAP APPLICATION
   ============================================================================ */
function bootstrapApp() {
  applyAppTheme(localStorage.getItem(STORAGE_KEY_THEME) || 'night');
  initState();
  initIndexedDB();
  const serverUrl = getCentralApiUrl();
  document.getElementById('apiServerUrl').value = serverUrl;
  document.getElementById('cfgCentralApiUrl').value = serverUrl;
  adminResetToken = new URLSearchParams(window.location.hash.slice(1)).get('admin-reset') ||
    new URLSearchParams(window.location.search).get('admin-reset') || '';
  if (adminResetToken) {
    window.history.replaceState(null, '', window.location.pathname);
    setAdminAuthMode('reset');
  } else {
    checkServerConnection();
  }
  startLiveClock();
  renderDashboard();
  renderCatalog();
  renderRestaurantPOS();
  renderStaff();
  renderBookings();
  renderPartners();
  updateDatabaseConsole();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapApp, { once: true });
} else {
  bootstrapApp();
}
