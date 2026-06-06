const VENO_BASE = "https://beta.venopayments.com";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.VENO_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "VENO_API_KEY não configurada" });
  }

  try {
    const body = req.body || {};
    const transactionId = body.transactionId || body.id;
    if (!transactionId) {
      return res.status(400).json({ error: "transactionId obrigatório" });
    }

    const venoRes = await fetch(
      `${VENO_BASE}/api/v1/pix/${encodeURIComponent(transactionId)}/status`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      }
    );

    const venoData = await venoRes.json();
    if (!venoRes.ok) {
      return res.status(venoRes.status).json(venoData);
    }

    const status = venoData.status === "paid" ? "paid" : venoData.status || "pending";

    return res.status(200).json({
      status,
      transactionId: venoData.id,
      paid_at: venoData.paid_at || null,
      amount: venoData.amount,
      external_id: venoData.external_id,
    });
  } catch (err) {
    return res.status(500).json({ status: "pending", error: err.message });
  }
}
