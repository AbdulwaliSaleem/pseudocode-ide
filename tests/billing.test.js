// Tests for the version 1.1 server checks (no network): AdMob SSV signatures, Paddle signatures and the
// purchase webhook parsers. Run with `npm test` (after the engine tests).
const crypto = require("crypto");
const assert = require("assert");
const { verifySsv } = require("../api/ad-reward.js");
const paddle = require("../api/_lib/providers/paddle.js");
const rc = require("../api/_lib/providers/revenuecat.js");

let passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; } catch (e) { failed++; console.log("FAIL", name, "-", e.message); }
}

(async () => {
  // A key pair standing in for Google's AdMob verifier key.
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = publicKey.export({ type: "spki", format: "pem" });
  const keys = async () => new Map([["123", pem]]);
  const sign = (msg) => crypto.sign("sha256", Buffer.from(msg), { key: privateKey, dsaEncoding: "der" }).toString("base64url");
  const uid = "11111111-2222-3333-4444-555555555555";
  const msg = `ad_network=5450213213286189855&ad_unit=7175844369&custom_data=ai_help&reward_amount=1&reward_item=credit&timestamp=${Date.now()}&transaction_id=abc123&user_id=${uid}`;

  await t("SSV: a good signature passes", async () => {
    const v = await verifySsv(`${msg}&signature=${sign(msg)}&key_id=123`, keys);
    assert.ok(v.ok); assert.strictEqual(v.params.get("user_id"), uid); assert.strictEqual(v.params.get("custom_data"), "ai_help");
  });
  await t("SSV: a changed reward fails", async () => {
    const v = await verifySsv(`${msg.replace("ai_help", "ai_task")}&signature=${sign(msg)}&key_id=123`, keys);
    assert.ok(!v.ok);
  });
  await t("SSV: an unknown key fails", async () => {
    const v = await verifySsv(`${msg}&signature=${sign(msg)}&key_id=999`, keys);
    assert.ok(!v.ok);
  });
  await t("SSV: no signature fails", async () => { assert.ok(!(await verifySsv(msg, keys)).ok); });

  process.env.PADDLE_WEBHOOK_SECRET = "pdl_ntfset_test";
  const body = JSON.stringify({ event_type: "subscription.activated", data: { id: "sub_1", status: "active", custom_data: { user_id: uid }, current_billing_period: { ends_at: "2030-01-01T00:00:00Z" } } });
  const ts = Math.floor(Date.now() / 1000);
  const h1 = crypto.createHmac("sha256", "pdl_ntfset_test").update(`${ts}:${body}`).digest("hex");
  await t("Paddle: a good signature passes", () => assert.ok(paddle.verify({ headers: { "paddle-signature": `ts=${ts};h1=${h1}` } }, body)));
  await t("Paddle: a changed body fails", () => assert.ok(!paddle.verify({ headers: { "paddle-signature": `ts=${ts};h1=${h1}` } }, body.replace("active", "trialing"))));
  await t("Paddle: an old timestamp fails", () => {
    const old = ts - 3600, h = crypto.createHmac("sha256", "pdl_ntfset_test").update(`${old}:${body}`).digest("hex");
    assert.ok(!paddle.verify({ headers: { "paddle-signature": `ts=${old};h1=${h}` } }, body));
  });
  await t("Paddle: active subscription gives Pro to the end of the period", () => {
    const c = paddle.changes(JSON.parse(body));
    assert.strictEqual(c.length, 1); assert.strictEqual(c[0].userId, uid); assert.ok(c[0].expires > Date.parse("2030-01-01T00:00:00Z"));
  });
  await t("Paddle: canceled ends Pro now", () => {
    const c = paddle.changes({ event_type: "subscription.canceled", data: { id: "s", status: "canceled", custom_data: { user_id: uid } } });
    assert.ok(c[0].expires <= Date.now());
  });

  process.env.REVENUECAT_WEBHOOK_AUTH = "rc-secret";
  await t("RevenueCat: the Authorization header is checked", () => {
    assert.ok(rc.verify({ headers: { authorization: "rc-secret" } }));
    assert.ok(rc.verify({ headers: { authorization: "Bearer rc-secret" } }));
    assert.ok(!rc.verify({ headers: { authorization: "nope" } }));
  });
  await t("RevenueCat: a Play purchase gives Pro until it expires", () => {
    const c = rc.changes({ event: { type: "INITIAL_PURCHASE", app_user_id: uid, expiration_at_ms: 1900000000000, store: "PLAY_STORE", product_id: "pseudoide_pro_monthly", id: "e1" } });
    assert.deepStrictEqual([c[0].userId, c[0].source, c[0].expires], [uid, "google_play", 1900000000000]);
  });
  await t("RevenueCat: a normal cancellation changes nothing; expiry ends Pro", () => {
    assert.strictEqual(rc.changes({ event: { type: "CANCELLATION", app_user_id: uid, cancel_reason: "UNSUBSCRIBE" } }).length, 0);
    assert.ok(rc.changes({ event: { type: "EXPIRATION", app_user_id: uid, store: "PLAY_STORE" } })[0].expires <= Date.now());
  });

  console.log(`billing: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
