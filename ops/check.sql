SELECT l.id FROM lots l LEFT JOIN ledger m ON l.id=m.lot GROUP BY l.id HAVING sum(m.delta)<>l.balance OR count(m.id)=0 OR l.balance<0;
SELECT r.id FROM rounds r LEFT JOIN items i ON r.id=i.rid AND i.kind='draw' GROUP BY r.id HAVING count(i.id)<>json_extract(r.state,'$.sold') OR coalesce(max(i.seq),0)<>count(i.id);
SELECT p.id,p.status FROM payments p LEFT JOIN lots l ON p.id=l.id WHERE p.status IN ('reserved','investigate','canceling','ready') OR (p.status='credited' AND l.id IS NULL) OR (p.status='refunded' AND l.balance<>0);
SELECT a.rid,a.rule FROM awards a LEFT JOIN items i ON a.item=i.id WHERE a.seq>0 AND (i.id IS NULL OR i.seq<>a.seq OR i.rid<>a.rid);
