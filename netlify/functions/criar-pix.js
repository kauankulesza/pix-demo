// netlify/functions/criar-pix.js
// Mesma lógica do server.js, só que empacotada como função serverless.
// IMPORTANTE: funções serverless "dormem" entre chamadas — o cache de token
// em memória às vezes some (cold start) e um novo token é pedido. É normal
// e não quebra nada, só gasta um pouco mais da cota de emissão de token.

const crypto = require("crypto");

const CAKTO_BASE = "https://api.cakto.com.br/public_api";
const CLIENT_ID = process.env.CAKTO_CLIENT_ID;
const CLIENT_SECRET = process.env.CAKTO_CLIENT_SECRET;

const OFFER_IDS = {
  50: process.env.CAKTO_OFFER_ID_50,
  100: process.env.CAKTO_OFFER_ID_100,
  150: process.env.CAKTO_OFFER_ID_150,
  200: process.env.CAKTO_OFFER_ID_200,
};

let tokenCache = { value: null, expiresAt: 0 };

async function getAccessToken() {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) {
    return tokenCache.value;
  }
  const res = await fetch(`${CAKTO_BASE}/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
  });
  if (!res.ok) throw new Error(`Falha ao autenticar na Cakto: ${res.status}`);
  const data = await res.json();
  tokenCache = { value: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
  return tokenCache.value;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ erro: "Método não permitido." }) };
  }

  try {
    const { nome, email, telefone, cpf, valor } = JSON.parse(event.body);

    if (!nome || !email || !telefone || !cpf) {
      return { statusCode: 400, body: JSON.stringify({ erro: "Preencha nome, e-mail, telefone e CPF." }) };
    }

    const offerId = OFFER_IDS[valor];
    if (!offerId) {
      return { statusCode: 400, body: JSON.stringify({ erro: `Nenhuma oferta configurada para o valor R$${valor}.` }) };
    }

    const token = await getAccessToken();
    const idempotencyKey = crypto.randomUUID();

    const cobranca = await fetch(`${CAKTO_BASE}/payments/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        paymentMethod: "pix",
        customer: {
          name: nome,
          email,
          phone: telefone,
          fingerprint: idempotencyKey,
          docType: "cpf",
          docNumber: cpf.replace(/\D/g, ""),
        },
        items: [{ offerId }],
        pixExpiresIn: 900,
      }),
    });

    const resultado = await cobranca.json();

    if (!cobranca.ok) {
      return { statusCode: cobranca.status, body: JSON.stringify({ erro: resultado }) };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        id: resultado.id,
        qrCode: resultado.pix.qrCode,
        expiraEm: resultado.pix.expirationDate,
      }),
    };
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: JSON.stringify({ erro: "Erro interno ao gerar o Pix." }) };
  }
};
