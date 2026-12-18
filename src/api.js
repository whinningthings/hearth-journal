const json = async (response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || data.error || 'The request came back empty-handed.');
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
};

const base = '';

export const api = {
  async list() {
    return json(await fetch(`${base}/api/entries`));
  },
  async get(id) {
    return json(await fetch(`${base}/api/entries/${id}`));
  },
  async create(input) {
    return json(
      await fetch(`${base}/api/entries`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
  },
  async update(id, input) {
    return json(
      await fetch(`${base}/api/entries/${id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
  },
  async remove(id) {
    return json(await fetch(`${base}/api/entries/${id}`, { method: 'DELETE' }));
  },
  async publish(id, options = {}) {
    return json(
      await fetch(`${base}/api/entries/${id}/publish`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(options),
      }),
    );
  },
  async importMedia(path) {
    return json(
      await fetch(`${base}/api/media`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path }),
      }),
    );
  },
  async categories() {
    return json(await fetch(`${base}/api/categories`));
  },
  async addCategory(name) {
    return json(
      await fetch(`${base}/api/categories`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      }),
    );
  },
  async removeCategory(name) {
    return json(
      await fetch(`${base}/api/categories/${encodeURIComponent(name)}`, { method: 'DELETE' }),
    );
  },
  async settings() {
    return json(await fetch(`${base}/api/settings`));
  },
  async saveSettings(input) {
    return json(
      await fetch(`${base}/api/settings`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
  },
};
