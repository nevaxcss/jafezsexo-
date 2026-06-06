const VENO_BASE = "https://beta.venopayments.com";

function parseUtm(query) {
  if (!query) return {};
  const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
  const out = {};
  for (const key of [
    "utm_source",
    "utm_campaign",
    "utm_medium",
    "utm_content",
    "utm_term",
    "src",
    "sck",
  ]) {
    const value = params.get(key);
    if (value) out[key] = value;
  }
  return out;
}

function productLabel(products) {
  if (!Array.isArray(products) || !products.length) return "Pedido Tenis";
  return products
    .map((p) => p.name || p.id || "Item")
    .filter(Boolean)
    .join(", ")
    .slice(0, 120);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.VENO_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "VENO_API_KEY não configurada no servidor",
    });
  }

  try {
    const body = req.body || {};
    const client = body.client || {};
    const amount = Math.round(Number(body.amount));
    if (!amount || amount < 100) {
      return res.status(400).json({ error: "Valor inválido" });
    }

    const name = String(client.name || "").trim() || "Cliente";
    const email = String(client.email || "").trim() || "cliente@email.com";
    const phone = String(client.phone || "11999999999").replace(/\D/g, "") || "11999999999";
    const document = String(client.document || "").replace(/\D/g, "");
    if (!document || (document.length !== 11 && document.length !== 14)) {
      return res.status(400).json({
        message: "Invalid request body.",
        detail: { buyer: ["CPF ou CNPJ inválido"] },
      });
    }

    const metadata = body.metadata || {};
    const externalId =
      metadata.session_id && metadata.funnel
        ? `${metadata.funnel}-${metadata.session_id}-${amount}`
        : `tenis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const venoBody = {
      amount,
      description: productLabel(body.products),
      external_id: externalId,
      payer: {
        name,
        email,
        document,
        phone,
      },
      ...parseUtm(metadata.utm),
    };

    if (metadata.ttclid) {
      venoBody.utm_content = venoBody.utm_content || metadata.ttclid;
    }

    const origin = req.headers.origin || req.headers.referer || "";
    if (origin) {
      venoBody.callback_url = undefined;
    }

    const venoRes = await fetch(`${VENO_BASE}/api/v1/pix`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Origin: origin || undefined,
        Referer: req.headers.referer || undefined,
      },
      body: JSON.stringify(venoBody),
    });

    const venoData = await venoRes.json();
    if (!venoRes.ok) {
      return res.status(venoRes.status).json({
        message: venoData.message || venoData.error || "Erro ao gerar PIX",
        detail: venoData,
      });
    }

    const pixCode =
      venoData.pix_copy_paste || venoData.qr_code_image || venoData.qr_code || "";

    return res.status(200).json({
      transactionId: venoData.id,
      status: venoData.status || "pending",
      pix: {
        code: pixCode,
        base64: null,
        image: null,
      },
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || "Erro interno ao gerar PIX",
    });
  }
}
