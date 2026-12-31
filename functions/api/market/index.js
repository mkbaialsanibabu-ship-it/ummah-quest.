import { neon } from "@neondatabase/serverless";
import { json, getPlayer, sameOrigin } from "../arena/_lib/arena-utils.js";

const CATALOG = [
 {id:"avatar_scout",slot:"avatar",category:"avatar",icon:"🧑🏽‍🎓",name:{en:"Desert Scout",ar:"كشاف الصحراء"},description:{en:"Your first adventurer.",ar:"مغامرك الأول."},price:0},
 {id:"avatar_guardian",slot:"avatar",category:"avatar",icon:"🧔🏽",name:{en:"Guardian",ar:"الحارس"},description:{en:"A brave guardian of the journey.",ar:"حارس شجاع للرحلة."},price:180},
 {id:"avatar_scholar",slot:"avatar",category:"avatar",icon:"🧕🏽",name:{en:"Scholar",ar:"العالمة"},description:{en:"A wise seeker of knowledge.",ar:"باحثة حكيمة عن العلم."},price:180},
 {id:"outfit_traveler",slot:"outfit",category:"clothing",icon:"🥻",name:{en:"Traveler Robe",ar:"رداء المسافر"},description:{en:"A classic journey outfit.",ar:"زي كلاسيكي للرحلة."},price:0},
 {id:"outfit_emerald",slot:"outfit",category:"clothing",icon:"🧥",name:{en:"Emerald Cloak",ar:"عباءة الزمرد"},description:{en:"A premium green cloak.",ar:"عباءة خضراء مميزة."},price:90},
 {id:"outfit_champion",slot:"outfit",category:"clothing",icon:"🛡️",name:{en:"Champion Armour",ar:"درع البطل"},description:{en:"Armour for brave quests.",ar:"درع للمهمات الشجاعة."},price:240},
 {id:"headwear_kufi",slot:"headwear",category:"clothing",icon:"🧢",name:{en:"Kufi Cap",ar:"طاقية"},description:{en:"A neat traditional cap.",ar:"طاقية تقليدية أنيقة."},price:45},
 {id:"headwear_turban",slot:"headwear",category:"clothing",icon:"🧣",name:{en:"Desert Turban",ar:"عمامة الصحراء"},description:{en:"A traveller's turban.",ar:"عمامة للمسافر."},price:70},
 {id:"accessory_lantern",slot:"accessory",category:"clothing",icon:"🏮",name:{en:"Knowledge Lantern",ar:"فانوس العلم"},description:{en:"Carry a light on your journey.",ar:"احمل نوراً في رحلتك."},price:85},
 {id:"accessory_shield",slot:"accessory",category:"clothing",icon:"🛡️",name:{en:"Golden Shield",ar:"الدرع الذهبي"},description:{en:"A golden champion shield.",ar:"درع ذهبي للبطل."},price:130},
 {id:"mount_horse",slot:"vehicle",category:"mount",icon:"🐎",name:{en:"Arabian Horse",ar:"الحصان العربي"},description:{en:"A loyal companion for the road.",ar:"رفيق وفيّ للطريق."},price:160},
 {id:"mount_blackhorse",slot:"vehicle",category:"mount",icon:"🐎",name:{en:"Midnight Stallion",ar:"حصان الليل"},description:{en:"A rare dark-coated horse.",ar:"حصان نادر داكن اللون."},price:260},
 {id:"vehicle_motorcycle",slot:"vehicle",category:"vehicle",icon:"🏍️",name:{en:"Desert Motorcycle",ar:"دراجة صحراوية"},description:{en:"A fast ride across the dunes.",ar:"وسيلة سريعة لعبور الكثبان."},price:320},
 {id:"vehicle_car",slot:"vehicle",category:"vehicle",icon:"🚙",name:{en:"Explorer 4×4",ar:"سيارة الاستكشاف"},description:{en:"Built for long-distance journeys.",ar:"مصممة للرحلات الطويلة."},price:480},
 {id:"vehicle_helicopter",slot:"vehicle",category:"vehicle",icon:"🚁",name:{en:"Sky Explorer",ar:"مروحية السماء"},description:{en:"Take your adventure to the skies.",ar:"انطلق بمغامرتك إلى السماء."},price:900}
];

export async function onRequestGet({ request, env }) {
 if (!env.DATABASE_URL) return json({code:"market_not_configured"},503);
 const player=await getPlayer(request,env).catch(()=>null);
 if(!player) return json({code:"player_required"},401);
 const sql=neon(env.DATABASE_URL);
 try {
  await sql`INSERT INTO player_market_purchases(player_id,item_id,price)
   VALUES (${player.id}::uuid,'avatar_scout',0),(${player.id}::uuid,'outfit_traveler',0)
   ON CONFLICT(player_id,item_id) DO NOTHING`;
  const [owned,loadout,wallet]=await Promise.all([
   sql`SELECT item_id FROM player_market_purchases WHERE player_id=${player.id}::uuid`,
   sql`SELECT equipped FROM player_market_loadouts WHERE player_id=${player.id}::uuid`,
   sql`SELECT GREATEST(0,COALESCE((SELECT SUM(points) FROM arena_score_events WHERE player_id=${player.id}::uuid AND verified=true),0)-COALESCE((SELECT SUM(price) FROM player_market_purchases WHERE player_id=${player.id}::uuid),0))::int AS balance`
  ]);
  const ids=new Set(owned.map(x=>x.item_id));
  return json({player:{name:player.display_name},balance:wallet[0]?.balance||0,owned:[...ids],equipped:loadout[0]?.equipped||{avatar:"avatar_scout",outfit:"outfit_traveler"},catalog:CATALOG});
 } catch { return json({code:"market_unavailable"},503); }
}

export async function onRequestPost({ request, env }) {
 if (!env.DATABASE_URL) return json({code:"market_not_configured"},503);
 if (!sameOrigin(request)) return json({code:"origin_not_allowed"},403);
 const player=await getPlayer(request,env).catch(()=>null);
 if(!player) return json({code:"player_required"},401);
 let body;try{body=await request.json()}catch{return json({code:"invalid_json"},400)}
 const item=CATALOG.find(x=>x.id===body.itemId);
 if(!item)return json({code:"unknown_item"},400);
 const sql=neon(env.DATABASE_URL);
 try {
  if(body.action==="buy"){
   const result=await sql`
    WITH wallet AS (
     SELECT GREATEST(0,
      COALESCE((SELECT SUM(points) FROM arena_score_events WHERE player_id=${player.id}::uuid AND verified=true),0)
      - COALESCE((SELECT SUM(price) FROM player_market_purchases WHERE player_id=${player.id}::uuid),0)
     )::int AS balance
    ), purchase AS (
     INSERT INTO player_market_purchases(player_id,item_id,price)
     SELECT ${player.id}::uuid,${item.id},${item.price} FROM wallet WHERE balance >= ${item.price}
     ON CONFLICT(player_id,item_id) DO NOTHING RETURNING item_id
    )
    SELECT (SELECT balance FROM wallet) AS balance,(SELECT count(*)::int FROM purchase) AS purchased,
     EXISTS(SELECT 1 FROM player_market_purchases WHERE player_id=${player.id}::uuid AND item_id=${item.id}) AS owned
   `;
   const row=result[0];
   if(!row.owned)return json({code:"not_enough_xp",balance:row.balance},402);
   if(!row.purchased)return json({code:"already_owned",balance:row.balance},409);
   return json({ok:true,balance:row.balance-item.price,itemId:item.id});
  }
  if(body.action==="equip"){
   const rows=await sql`
    INSERT INTO player_market_loadouts(player_id,equipped)
    SELECT ${player.id}::uuid,jsonb_build_object(${item.slot},${item.id})
    WHERE EXISTS(SELECT 1 FROM player_market_purchases WHERE player_id=${player.id}::uuid AND item_id=${item.id})
    ON CONFLICT(player_id) DO UPDATE SET equipped=player_market_loadouts.equipped || jsonb_build_object(${item.slot},${item.id}),updated_at=now()
    RETURNING equipped
   `;
   if(!rows.length)return json({code:"item_not_owned"},403);
   return json({ok:true,equipped:rows[0].equipped});
  }
  return json({code:"unknown_action"},400);
 } catch { return json({code:"market_unavailable"},503); }
}
