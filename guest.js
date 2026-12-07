const guestState = {
  rooms: [],
  ratings: {},
  settings: {},
  customer: null,
  bookings: [],
  eligibleRooms: new Set(),
  customerRatings: {}
};

const API_SERVER_STORAGE_KEY = 'grp_pms_api_server_url_v1';
const THEME_STORAGE_KEY = 'grp_pms_theme_v1';

function applyAppTheme(theme) {
  const selectedTheme = theme === 'day' ? 'day' : 'night';
  document.body.dataset.theme = selectedTheme;
  localStorage.setItem(THEME_STORAGE_KEY, selectedTheme);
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

async function readGuestJsonResponse(response, operation) {
  const body = await response.text();
  if (!body.trim()) {
    throw new Error(`${operation} returned an empty response (HTTP ${response.status}). Check the hotel server address and restart the server.`);
  }
  try {
    return JSON.parse(body);
  } catch {
    const contentType = response.headers.get('content-type') || 'unknown content type';
    throw new Error(`${operation} returned an invalid response (HTTP ${response.status}, ${contentType}). Check the hotel server address.`);
  }
}

function normalizeGuestApiUrl(value) {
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

function getGuestApiUrl() {
  const saved = localStorage.getItem(API_SERVER_STORAGE_KEY);
  if (saved) {
    const savedUrl = getGuestApiUrlForCentralServer(saved);
    if (isGitHubPagesHost() && savedUrl && new URL(savedUrl).hostname.endsWith('.github.io')) {
      localStorage.removeItem(API_SERVER_STORAGE_KEY);
      return '';
    }
    return savedUrl;
  }
  if (window.HOTEL_APP_NATIVE) return '';
  if (isGitHubPagesHost()) return '';
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    return getGuestApiUrlForCentralServer(window.location.origin);
  }
  return window.location.protocol === 'file:' ? 'http://localhost:3000' : '';
}

function getGuestApiUrlForCentralServer(value) {
  const serverUrl = normalizeGuestApiUrl(value);
  if (!serverUrl) return '';
  const url = new URL(serverUrl);
  if (['localhost', '127.0.0.1', '::1'].includes(url.hostname) && url.port === '5500') {
    url.port = '3000';
    return url.origin;
  }
  return serverUrl;
}

async function guestApi(path, options = {}) {
  const baseUrl = getGuestApiUrl();
  if (!baseUrl) throw new Error('Set the hotel central HTTPS server address first.');
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const result = await readGuestJsonResponse(response, 'Hotel server request');
  if (!response.ok) {
    const error = new Error(result.error || `Request failed (HTTP ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return result;
}

function showGuestMessage(message, isError = false) {
  const element = document.getElementById('guestMessage');
  element.textContent = message;
  element.classList.toggle('is-error', isError);
}

function showAuthMessage(message, isError = false) {
  const element = document.getElementById('authMessage');
  element.textContent = message;
  element.classList.toggle('is-error', isError);
}

function showRegistrationSuccess(email, customerNumber) {
  document.getElementById('registrationSuccessEmail').textContent = email;
  document.getElementById('registrationSuccessCustomerId').textContent = customerNumber || '';
  document.getElementById('registrationSuccessCustomerIdRow').hidden = !customerNumber;
  document.getElementById('registrationSuccessDialog').showModal();
}

function closeRegistrationSuccess() {
  document.getElementById('registrationSuccessDialog').close();
}

function toggleRegistrationPasswordVisibility() {
  const passwordInput = document.getElementById('registerPassword');
  const toggleButton = document.getElementById('registerPasswordVisibility');
  const showPassword = passwordInput.type === 'password';
  passwordInput.type = showPassword ? 'text' : 'password';
  toggleButton.textContent = showPassword ? 'Hide' : 'Show';
  toggleButton.setAttribute('aria-label', `${showPassword ? 'Hide' : 'Show'} password`);
  toggleButton.setAttribute('aria-pressed', String(showPassword));
}

function resetRegistrationPasswordVisibility() {
  const passwordInput = document.getElementById('registerPassword');
  if (passwordInput.type === 'text') toggleRegistrationPasswordVisibility();
}

async function copyRegistrationPassword() {
  const passwordInput = document.getElementById('registerPassword');
  if (!passwordInput.value) {
    showAuthMessage('Enter or generate a password before copying it.', true);
    return;
  }
  try {
    await navigator.clipboard.writeText(passwordInput.value);
    showAuthMessage('Password copied. Save it somewhere secure.', false);
  } catch {
    passwordInput.focus();
    passwordInput.select();
    showAuthMessage('Clipboard access is unavailable. The password is selected so you can copy it manually.', true);
  }
}

function generateRegistrationPassword() {
  if (!window.crypto || !window.crypto.getRandomValues) {
    showAuthMessage('Secure password generation is not available in this browser. You can create a password manually.', true);
    return;
  }
  const characterSets = [
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    'abcdefghijklmnopqrstuvwxyz',
    '0123456789',
    '!@#$%^&*_-'
  ];
  const characters = characterSets.join('');
  const randomIndex = max => {
    const values = new Uint32Array(1);
    const range = 0x100000000;
    const limit = range - (range % max);
    do {
      window.crypto.getRandomValues(values);
    } while (values[0] >= limit);
    return values[0] % max;
  };
  const password = characterSets.map(set => set[randomIndex(set.length)]);
  while (password.length < 20) password.push(characters[randomIndex(characters.length)]);
  for (let index = password.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    [password[index], password[swapIndex]] = [password[swapIndex], password[index]];
  }
  const passwordInput = document.getElementById('registerPassword');
  passwordInput.value = password.join('');
  document.getElementById('copyRegistrationPasswordButton').disabled = false;
  if (passwordInput.type === 'password') toggleRegistrationPasswordVisibility();
}

function safeRoomImage(value) {
  try {
    const imageUrl = new URL(value, window.location.href);
    return ['https:', 'http:'].includes(imageUrl.protocol) ? imageUrl.href : '';
  } catch {
    return '';
  }
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function renderRatingSummary(roomNo) {
  const summary = guestState.ratings[String(roomNo)];
  const wrapper = document.createElement('div');
  wrapper.className = 'room-rating-summary';
  const stars = createTextElement('span', 'room-rating-stars', summary ? '★★★★★' : '☆☆☆☆☆');
  stars.setAttribute('aria-hidden', 'true');
  const label = summary
    ? `${summary.average.toFixed(1)} out of 5 · ${summary.count} ${summary.count === 1 ? 'rating' : 'ratings'}`
    : 'Not rated yet';
  wrapper.append(stars, createTextElement('span', '', label));
  wrapper.setAttribute('aria-label', label);
  return wrapper;
}

function renderRooms() {
  const grid = document.getElementById('roomGrid');
  grid.replaceChildren();
  if (!guestState.rooms.length) {
    grid.appendChild(createTextElement('p', 'guest-muted', 'Room details are not available yet. Please check back soon.'));
    return;
  }

  guestState.rooms.forEach(room => {
    const card = document.createElement('article');
    card.className = 'guest-room-card';
    const image = document.createElement('img');
    image.className = 'guest-room-image';
    image.src = safeRoomImage(room.photos && room.photos[0]);
    image.alt = `${room.type} room ${room.room_no}`;
    image.loading = 'lazy';
    image.addEventListener('error', () => image.removeAttribute('src'), { once: true });

    const content = document.createElement('div');
    content.className = 'guest-room-content';
    content.appendChild(createTextElement('p', 'guest-eyebrow', `ROOM ${room.room_no} · FLOOR ${room.floor || '—'}`));
    content.appendChild(createTextElement('h3', '', room.type || 'Guest room'));
    content.appendChild(createTextElement('p', 'guest-room-price', `₹${Number(room.price || 0).toLocaleString('en-IN')} / night`));
    content.appendChild(createTextElement('p', 'guest-muted', `${room.size || ''}${room.bed ? ` · ${room.bed}` : ''}`.trim()));
    content.appendChild(renderRatingSummary(room.room_no));

    const status = createTextElement('span', `guest-room-status status-${String(room.status || '').toLowerCase()}`, room.status || 'Status unavailable');
    content.appendChild(status);

    if (Array.isArray(room.features) && room.features.length) {
      const features = document.createElement('p');
      features.className = 'guest-room-features';
      features.textContent = room.features.join(' · ');
      content.appendChild(features);
    }

    const actions = document.createElement('div');
    actions.className = 'guest-room-actions';
    const ratingControls = document.createElement('div');
    ratingControls.className = 'guest-rating-controls';
    ratingControls.setAttribute('aria-label', 'Rate this room from one to five stars');
    const canRate = guestState.customer && guestState.eligibleRooms.has(Number(room.room_no));
    const currentRating = Number(guestState.customerRatings[String(room.room_no)] || 0);
    for (let rating = 1; rating <= 5; rating += 1) {
      const star = document.createElement('button');
      star.type = 'button';
      star.className = `guest-rating-star${rating <= currentRating ? ' selected' : ''}`;
      star.textContent = '★';
      star.setAttribute('aria-label', `Rate ${rating} out of 5 stars`);
      star.disabled = !canRate;
      star.addEventListener('click', () => submitRoomRating(room.room_no, rating));
      ratingControls.appendChild(star);
    }
    const ratingHint = createTextElement(
      'small',
      'guest-rating-hint',
      !guestState.customer
        ? 'Sign in, then rate after a completed stay'
        : canRate
          ? 'Your rating can be updated'
          : 'Available after you complete a stay here'
    );
    actions.append(ratingControls, ratingHint);

    const whatsapp = makeWhatsAppLink(room);
    if (whatsapp) actions.appendChild(whatsapp);
    content.appendChild(actions);
    card.append(image, content);
    grid.appendChild(card);
  });
}

function makeWhatsAppLink(room) {
  const number = String(guestState.settings.whatsappNumber || '').replace(/\D/g, '');
  if (number.length < 8 || number.length > 15) return null;
  const link = document.createElement('a');
  link.className = 'btn btn-success guest-room-whatsapp';
  setWhatsAppChatLink(link, number, `Hello, I would like to enquire about room ${room.room_no}.`);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Chat directly on WhatsApp';
  return link;
}

function setWhatsAppChatLink(link, number, message) {
  const digits = String(number || '').replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return;
  const encodedMessage = message ? `?text=${encodeURIComponent(message)}` : '';
  const webUrl = `https://wa.me/${digits}${encodedMessage}`;
  const appUrl = `whatsapp://send?phone=${digits}${message ? `&text=${encodeURIComponent(message)}` : ''}`;
  link.href = webUrl;
  link.addEventListener('click', event => {
    if (!window.HOTEL_APP_NATIVE && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return;
    event.preventDefault();
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return;
      window.clearTimeout(fallbackTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
    const fallbackTimer = window.setTimeout(() => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (document.visibilityState === 'visible') window.location.assign(webUrl);
    }, 1200);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.location.href = appUrl;
  });
}

function renderAccount() {
  const authPanel = document.getElementById('authPanel');
  const accountPanel = document.getElementById('accountPanel');
  authPanel.hidden = Boolean(guestState.customer);
  accountPanel.hidden = !guestState.customer;
  if (!guestState.customer) return;

  document.getElementById('customerGreeting').textContent = `Welcome, ${guestState.customer.name}`;
  document.getElementById('customerEmail').textContent = guestState.customer.email;
  const customerId = document.getElementById('customerId');
  customerId.textContent = guestState.customer.customerNumber
    ? `Customer ID: ${guestState.customer.customerNumber}`
    : '';
  customerId.hidden = !guestState.customer.customerNumber;
  document.getElementById('customerCashbackOffer').hidden = false;
  const list = document.getElementById('bookingList');
  list.replaceChildren();
  if (!guestState.bookings.length) {
    list.appendChild(createTextElement('p', 'guest-muted', 'No bookings are linked to this email yet.'));
  } else {
    guestState.bookings.forEach(booking => {
      const item = document.createElement('div');
      item.className = 'guest-booking-item';
      item.append(
        createTextElement('strong', '', `Room ${booking.room} · ${booking.type || 'Stay'}`),
        createTextElement('span', '', `${booking.checkIn || '—'} to ${booking.checkOut || '—'}`),
        createTextElement('span', 'guest-booking-status', booking.status || 'Booking')
      );
      list.appendChild(item);
    });
  }
}

function toggleAuthMode() {
  const registerForm = document.getElementById('registerForm');
  const loginForm = document.getElementById('loginForm');
  const isRegistering = !registerForm.hidden;
  registerForm.hidden = isRegistering;
  loginForm.hidden = !isRegistering;
  document.getElementById('authHeading').textContent = isRegistering ? 'Sign in to your account' : 'Create an account';
  document.getElementById('authModeButton').textContent = isRegistering ? 'Create account instead' : 'Sign in instead';
  showAuthMessage(!isRegistering && guestState.settings.customerRegistrationEnabled === false
    ? 'New customer registration is temporarily unavailable because hotel email verification is not configured. Existing verified customers can still sign in.'
    : '');
}

async function loadCustomerAccount() {
  const data = await guestApi('/api/customer/me');
  guestState.customer = data.customer;
  guestState.bookings = data.bookings;
  guestState.eligibleRooms = new Set(data.eligibleRooms);
  guestState.customerRatings = data.customerRatings;
  renderAccount();
  renderRooms();
}

async function submitRoomRating(room, rating) {
  try {
    const result = await guestApi('/api/customer/reviews', {
      method: 'POST',
      body: JSON.stringify({ room, rating })
    });
    guestState.ratings = result.ratings;
    guestState.customerRatings[String(room)] = rating;
    renderRooms();
    showGuestMessage('Thank you. Your room rating has been saved.');
  } catch (error) {
    showGuestMessage(error.message, true);
  }
}

async function submitCustomerForm(event, endpoint) {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const originalButtonText = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = endpoint.endsWith('/login') ? 'Signing in…' : 'Creating account…';
  form.setAttribute('aria-busy', 'true');
  showAuthMessage('');
  let loginAccepted = false;
  try {
    const fields = Object.fromEntries(new FormData(form).entries());
    if (typeof fields.email === 'string') fields.email = fields.email.trim();
    if (endpoint.endsWith('/register')) fields.privacyConsent = document.getElementById('privacyConsent').checked;
    const result = await guestApi(endpoint, { method: 'POST', body: JSON.stringify(fields) });
    loginAccepted = endpoint.endsWith('/login');
    if (result.verificationRequired) {
      document.getElementById('loginEmail').value = fields.email;
      document.getElementById('resendVerificationButton').hidden = false;
      form.reset();
      resetRegistrationPasswordVisibility();
      document.getElementById('copyRegistrationPasswordButton').disabled = true;
      toggleAuthMode();
      showAuthMessage('');
      showRegistrationSuccess(fields.email, result.customerNumber);
      return;
    }
    await loadCustomerAccount();
    form.reset();
    renderRooms();
    showAuthMessage('You are signed in. Your bookings and eligible room ratings are now available.');
  } catch (error) {
    if (endpoint.endsWith('/login') && !loginAccepted && error.status === 401) {
      const registrationUnavailable = guestState.settings.customerRegistrationEnabled === false;
      document.getElementById('resendVerificationButton').hidden = registrationUnavailable;
      showAuthMessage(
        registrationUnavailable
          ? 'Sign-in failed. Check your email and password. New accounts must verify their email first, but hotel email verification is not configured right now. Please contact hotel staff.'
          : 'Sign-in failed. Check your email and password. If this is a new account, verify your email first or request a new verification email below.',
        true
      );
    } else {
      showAuthMessage(error.message, true);
    }
    if (endpoint.endsWith('/register')) {
      document.getElementById('loginEmail').value = document.getElementById('registerEmail').value;
      document.getElementById('resendVerificationButton').hidden = false;
    }
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalButtonText;
    form.removeAttribute('aria-busy');
  }
}

async function resendVerificationEmail() {
  const email = document.getElementById('registerEmail').value.trim() ||
    document.getElementById('loginEmail').value.trim();
  if (!email) {
    showAuthMessage('Enter the email address used to create your account first.', true);
    return;
  }
  try {
    const result = await guestApi('/api/customer/verification/resend', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
    showAuthMessage(result.message);
  } catch (error) {
    showAuthMessage(error.message, true);
  }
}

async function verifyEmailLink() {
  const parameters = new URLSearchParams(window.location.search);
  const token = parameters.get('verify');
  if (!token) return;
  try {
    await guestApi('/api/customer/verify', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
    window.history.replaceState({}, '', window.location.pathname);
    if (!document.getElementById('registerForm').hidden) toggleAuthMode();
    showAuthMessage('Your email is verified. Sign in to view bookings and rate completed stays.');
  } catch (error) {
    window.history.replaceState({}, '', window.location.pathname);
    showAuthMessage(error.message, true);
  }
}

async function signOutCustomer() {
  try {
    await guestApi('/api/customer/logout', { method: 'POST' });
    guestState.customer = null;
    guestState.bookings = [];
    guestState.eligibleRooms.clear();
    guestState.customerRatings = {};
    renderAccount();
    renderRooms();
    showGuestMessage('You have signed out.');
  } catch (error) {
    showGuestMessage(error.message, true);
  }
}

async function loadGuestPage() {
  const serverForm = document.getElementById('guestServerForm');
  const serverUrl = getGuestApiUrl();
  if (!serverUrl) {
    serverForm.hidden = false;
    document.getElementById('guestServerUrl').value = localStorage.getItem(API_SERVER_STORAGE_KEY) || '';
    showGuestMessage(isGitHubPagesHost()
      ? 'GitHub Pages only hosts the app files. Enter the hotel server’s HTTPS URL to load shared rooms, accounts and ratings.'
      : 'Connect to the hotel central server to load rooms, accounts and ratings.', !isGitHubPagesHost());
    return;
  }
  try {
    const [rooms, ratings, settings] = await Promise.all([
      guestApi('/api/public/rooms'),
      guestApi('/api/public/room-ratings'),
      guestApi('/api/public/settings')
    ]);
    guestState.rooms = rooms;
    guestState.ratings = ratings;
    guestState.settings = settings;
    serverForm.hidden = true;
    document.getElementById('hotelName').textContent = settings.hotelName || 'Hotel';
    const registrationSubmit = document.getElementById('registerSubmitButton');
    if (settings.customerRegistrationEnabled === false) {
      registrationSubmit.disabled = true;
      showAuthMessage('New customer registration is temporarily unavailable because hotel email verification is not configured. Existing verified customers can still sign in.', true);
    } else {
      registrationSubmit.disabled = false;
      showAuthMessage('');
    }
    const contactParts = [settings.phone, settings.email].filter(Boolean);
    document.getElementById('hotelContact').textContent = contactParts.join(' · ');

    const number = String(settings.whatsappNumber || '').replace(/\D/g, '');
    const whatsappLink = document.getElementById('whatsappLink');
    if (number.length >= 8 && number.length <= 15) {
      setWhatsAppChatLink(whatsappLink, number, 'Hello, I would like to know more about your hotel.');
      whatsappLink.hidden = false;
    }
    renderRooms();

    try {
      await loadCustomerAccount();
    } catch (error) {
      if (!error.message.includes('sign in')) throw error;
    }
  } catch (error) {
    serverForm.hidden = false;
    document.getElementById('guestServerUrl').value = serverUrl;
    showGuestMessage(`Could not load hotel information: ${error.message}`, true);
  }
}

function saveGuestServerUrl(event) {
  event.preventDefault();
  const value = getGuestApiUrlForCentralServer(document.getElementById('guestServerUrl').value);
  if (!value) {
    showGuestMessage('Enter a valid HTTPS server URL (HTTP is allowed only for localhost).', true);
    return;
  }
  localStorage.setItem(API_SERVER_STORAGE_KEY, value);
  loadGuestPage();
}

document.getElementById('authModeButton').addEventListener('click', toggleAuthMode);
document.getElementById('registerForm').addEventListener('submit', event => submitCustomerForm(event, '/api/customer/register'));
document.getElementById('loginForm').addEventListener('submit', event => submitCustomerForm(event, '/api/customer/login'));
document.getElementById('resendVerificationButton').addEventListener('click', resendVerificationEmail);
document.getElementById('logoutButton').addEventListener('click', signOutCustomer);
document.getElementById('guestServerForm').addEventListener('submit', saveGuestServerUrl);
document.getElementById('generateRegistrationPasswordButton').addEventListener('click', generateRegistrationPassword);
document.getElementById('copyRegistrationPasswordButton').addEventListener('click', copyRegistrationPassword);
document.getElementById('registerPassword').addEventListener('input', event => {
  document.getElementById('copyRegistrationPasswordButton').disabled = !event.currentTarget.value;
});
document.getElementById('registerPasswordVisibility').addEventListener('click', toggleRegistrationPasswordVisibility);
applyAppTheme(localStorage.getItem(THEME_STORAGE_KEY) || 'night');
loadGuestPage();
verifyEmailLink();
