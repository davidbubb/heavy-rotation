/**
 * concerts.js — setlist.fm attended-show history and summary statistics.
 */
const ConcertHistory = (() => {
  const API_BASE = 'https://api.setlist.fm/rest/1.0';
  const form = document.getElementById('concert-form');
  const usernameInput = document.getElementById('concert-username');
  const apiKeyInput = document.getElementById('concert-api-key');
  const loadButton = document.getElementById('concert-load');
  const status = document.getElementById('concert-status');
  const results = document.getElementById('concert-results');
  const statsContainer = document.getElementById('concert-stats');
  const listContainer = document.getElementById('concert-list');

  if (!form) return {};

  usernameInput.value = localStorage.getItem('hv_setlist_username') || '';
  apiKeyInput.value = sessionStorage.getItem('hv_setlist_apikey') || '';

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.dataset.state = isError ? 'error' : 'info';
  }

  async function getAttendedSetlists(username, apiKey) {
    const allSetlists = [];
    let page = 1;
    let totalPages = 1;

    do {
      const url = new URL(`${API_BASE}/user/${encodeURIComponent(username)}/attended`);
      url.searchParams.set('p', page);

      let response;
      try {
        response = await fetch(url, {
          headers: {
            Accept: 'application/json',
            'x-api-key': apiKey,
          },
        });
      } catch (error) {
        throw new Error(`Could not reach setlist.fm. Check your connection and try again. (${error.message})`);
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('setlist.fm rejected the API key or username. Check both values and try again.');
        }
        throw new Error(`setlist.fm returned an error (${response.status}). Please try again later.`);
      }

      const data = await response.json();
      const setlists = data.setlist;
      if (setlists && !Array.isArray(setlists)) allSetlists.push(setlists);
      else if (Array.isArray(setlists)) allSetlists.push(...setlists);

      const total = Number(data.total);
      const pageSize = Number(data.itemsPerPage) || 20;
      totalPages = Number.isFinite(total) ? Math.ceil(total / pageSize) : page;
      page += 1;

      if (page <= totalPages) {
        setStatus(`Loading concert history… page ${page - 1} of ${totalPages}`);
        await new Promise(resolve => setTimeout(resolve, 550));
      }
    } while (page <= totalPages);

    return allSetlists;
  }

  function showDate(setlist) {
    const [day, month, year] = (setlist.eventDate || '').split('-').map(Number);
    if (!day || !month || !year) return 'Date unavailable';
    return new Date(year, month - 1, day).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function countBy(setlists, getKey) {
    const counts = new Map();
    for (const setlist of setlists) {
      const key = getKey(setlist);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }

  function safeSetlistUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === 'www.setlist.fm' ? url.toString() : '';
    } catch {
      return '';
    }
  }

  function createStat(label, value) {
    const card = document.createElement('div');
    card.className = 'concert-stat';

    const labelElement = document.createElement('span');
    labelElement.className = 'concert-stat-label';
    labelElement.textContent = label;

    const valueElement = document.createElement('span');
    valueElement.className = 'concert-stat-value';
    valueElement.textContent = value;

    card.append(labelElement, valueElement);
    return card;
  }

  function render(setlists) {
    const artists = countBy(setlists, setlist => setlist.artist?.name);
    const cities = countBy(setlists, setlist => {
      const city = setlist.venue?.city;
      return city ? [city.name, city.country?.name].filter(Boolean).join(', ') : '';
    });
    const sorted = [...setlists].sort((a, b) => {
      const [ad, am, ay] = (a.eventDate || '').split('-').map(Number);
      const [bd, bm, by] = (b.eventDate || '').split('-').map(Number);
      return new Date(by, bm - 1, bd) - new Date(ay, am - 1, ad);
    });

    statsContainer.replaceChildren(
      createStat('Shows attended', String(setlists.length)),
      createStat('Artists seen', String(artists.length)),
      createStat('Cities visited', String(cities.length)),
      createStat('Most-seen artist', artists[0]?.[0] || '—'),
    );

    listContainer.replaceChildren();
    for (const setlist of sorted.slice(0, 12)) {
      const card = document.createElement('article');
      card.className = 'concert-card';

      const title = document.createElement('h4');
      title.textContent = setlist.artist?.name || 'Unknown artist';
      card.append(title);

      const venue = document.createElement('p');
      venue.textContent = setlist.venue?.name || 'Venue unavailable';
      card.append(venue);

      const city = setlist.venue?.city;
      const location = document.createElement('p');
      location.textContent = [city?.name, city?.country?.name].filter(Boolean).join(', ');
      if (location.textContent) card.append(location);

      const date = document.createElement('p');
      date.textContent = showDate(setlist);
      card.append(date);

      const setlistUrl = safeSetlistUrl(setlist.url);
      if (setlistUrl) {
        const link = document.createElement('a');
        link.href = setlistUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'View setlist';
        card.append(link);
      }
      listContainer.append(card);
    }

    results.classList.remove('hidden');
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const username = usernameInput.value.trim();
    const apiKey = apiKeyInput.value.trim();
    if (!username || !apiKey) return;

    localStorage.setItem('hv_setlist_username', username);
    sessionStorage.setItem('hv_setlist_apikey', apiKey);
    loadButton.disabled = true;
    results.classList.add('hidden');
    setStatus('Loading concert history…');

    try {
      const setlists = await getAttendedSetlists(username, apiKey);
      render(setlists);
      setStatus(setlists.length ? `Loaded ${setlists.length} attended shows.` : 'No attended shows found for this setlist.fm account.');
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      loadButton.disabled = false;
    }
  });

  return {};
})();
