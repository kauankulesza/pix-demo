// netlify/functions/status-pedido.js
const CAKTO_BASE = "https://api.cakto.com.br/public_api";
const CLIENT_ID = process.env.CAKTO_CLIENT_ID;
const CLIENT_SECRET = process.env.CAKTO_CLIENT_SECRET;

async function getAccessToken() {
  const res = await fetch(`${CAKTO_BASE}/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
  });
  const data = await res.json();
  return data.access_token;
}

exports.handler = async (event) => {
  // URL chega como /.netlify/functions/status-pedido/<id> (ver redirect no netlify.toml)
  const id = event.path.split("/").pop();
  const token = await getAccessToken();

  const r = await fetch(`${CAKTO_BASE}/orders/${id}/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await r.json();

  return { statusCode: 200, body: JSON.stringify({ status: data.status }) };
};
