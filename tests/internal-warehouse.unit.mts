
import test from "node:test";
import assert from "node:assert/strict";
import { accessReason, beginReceipt, canReceiveOrder, moneyCents, parseVat, positiveQuantity, quoteAffordable, receiptPayload, safePhotoUrl, type Receiving } from "../src/pages/integrations/internal-warehouse.ts";

test("source amounts and quantities are exact or rejected, never coerced to zero",()=>{
 assert.equal(moneyCents("48.07"),4807);assert.equal(moneyCents("0"),0);assert.equal(moneyCents(""),null);
 assert.equal(moneyCents("1.001"),null);assert.equal(moneyCents("-1"),null);
 assert.equal(positiveQuantity("2",3),2);assert.equal(positiveQuantity("2.5",4),null);assert.equal(positiveQuantity("4",3),null);
 assert.equal(parseVat("22,00"),2200);assert.equal(parseVat("101"),null);
});
test("review requires provider quote, verified delivery and sufficient funds",()=>{
 const quote={total:"50.05",wallet_available:"50.05",shipping_address:{business_address:"Verified address",store_name:"Store"},items:[{id:1,warehouse_product_id:3,quantity:1}],quote_fingerprint:"a".repeat(64)};
 assert.equal(quoteAffordable(quote),true);
 assert.equal(quoteAffordable({...quote,wallet_available:"50.04"}),false);
 assert.equal(quoteAffordable({...quote,shipping_address:null}),false);
 assert.equal(quoteAffordable({...quote,quote_fingerprint:"invalid"}),false);
});
test("paid and delivered is the only order receiving combination",()=>{
 assert.equal(canReceiveOrder({status:"delivered",payment_status:"paid"}),true);
 for(const status of ["pending","confirmed","processing","shipped","cancelled"]) assert.equal(canReceiveOrder({status,payment_status:"paid"}),false);
 assert.equal(canReceiveOrder({status:"delivered",payment_status:"refunded"}),false);
});
test("receipt draft does not prefill quantity or guesses; accepted partial line requires evidence, match, net and confirmation",()=>{
 const order:Receiving={order_id:1,order_number:"WH-1",eligible:true,lines:[{order_item_id:4,sku:"SKU-1",product_name:"Example",ordered:4,received:1,outstanding:3,mapped_product_id:77,mapping_status:"mapped",candidates:[]}],locations:[{id:11,name:"Stock"}],suppliers:[{id:21,name:"Supplier"}],existing_receipts:[]};
 const draft=beginReceipt(order,"2026-12-25");assert.equal(draft.lines[0].quantity,"0");assert.equal(draft.lines[0].unit_cost,"");assert.equal(receiptPayload(draft,order,"test"),null);
 draft.supplier_id="21";draft.location_id="11";draft.evidence_reference="Invoice 42";draft.physical_confirmed=true;
 const line=draft.lines[0];line.quantity="2";line.identity_confirmed=true;line.identity_reference="Verified label";line.unit_cost="10.25";
 const payload=receiptPayload(draft,order,"test");assert.equal(payload?.lines[0].quantity,2);assert.equal(payload?.lines[0].unit_cost,"10.25");
 line.quantity="4";assert.equal(receiptPayload(draft,order,"test"),null);
 line.quantity="1";draft.document_number="DDT 42";assert.equal(receiptPayload(draft,order,"test"),null);
 draft.document_date="2026-12-25";assert.equal(receiptPayload(draft,order,"test"),null);
 line.vat="22";assert.equal(receiptPayload(draft,order,"test")?.lines[0].vat_basis_points,2200);
 line.identity_confirmed=false;assert.equal(receiptPayload(draft,order,"test"),null);
});
test("remote photo links are limited to secure or explicit local-test URLs",()=>{
 assert.equal(safePhotoUrl("javascript:alert(1)"),undefined);
 assert.equal(safePhotoUrl("file:///C:/test"),undefined);
 assert.equal(safePhotoUrl("https://user:pass@example.com/photo"),undefined);
 assert.equal(safePhotoUrl("http://example.com/photo"),undefined);
 assert.equal(safePhotoUrl("https://example.com/photo"),"https://example.com/photo");
 assert.equal(safePhotoUrl("http://127.0.0.1:8100/photo"),"http://127.0.0.1:8100/photo");
 assert.ok(accessReason("subscription_required",true).includes("abbonamento"));
});

