#!/bin/bash
# Tests the prize logic and access rules on a throwaway local database.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${DB:-pamasko_test}
q(){ psql -X -qAt -v ON_ERROR_STOP=1 -d $DB -c "$1"; }
as(){ q "set role authenticated; set request.jwt.claim.sub='$1'; $2"; }
anon(){ q "set role anon; $1"; }
ok(){ [ "$2" = "$3" ] && echo "PASS $1" || { echo "FAIL $1: got '$2', expected '$3'"; exit 1; }; }
denied(){ if "${@:2}" >/dev/null 2>&1; then echo "FAIL $1: was allowed"; exit 1; else echo "PASS $1"; fi; }
A=11111111-1111-1111-1111-111111111111; B=22222222-2222-2222-2222-222222222222
PEOPLE=$(python3 -c "import json;print(json.dumps([{'nickname':f'Kid{i}','relation':'Inaanak' if i else None} for i in range(20)]))")
G=$(as $A "select create_game('Ninong Test','Hi','$PEOPLE','[{\"qty\":19,\"amount\":100},{\"qty\":1,\"amount\":500}]')")
denied "prize count must match people" as $A "select create_game('X','','$PEOPLE','[{\"qty\":1,\"amount\":100}]')"
denied "guest cannot create a game" anon "select create_game('X','','[]','[]')"
denied "guest cannot read prizes table" anon "select * from prizes"
denied "host cannot edit prizes table" as $A "update prizes set amount=9999"
ok "other host cannot see game" "$(as $B "select game_detail('$G')")" ""
denied "other host cannot delete game" as $B "select delete_game('$G')"
T=$(q "select token from players where seq=1")
denied "relationship required if host left it open" anon "select open_gift('$T',3,null)"
denied "made-up relationship refused" anon "select open_gift('$T',3,'Boss')"
denied "gift number must be 1-9" anon "select open_gift('$T',10,'Kawork')"
for i in $(seq 1 12); do anon "select open_gift('$T',$((i%9+1)),'Kawork')->>'verify_code'" & done > /tmp/pm_same; wait
ok "12 simultaneous taps give one result" "$(sort -u /tmp/pm_same | wc -l)" 1
ok "one prize used" "$(q "select count(*) from prizes where player_id is not null")" 1
for t in $(q "select token from players"); do anon "select open_gift('$t',5,'Friend')" >/dev/null & done; wait
ok "20 simultaneous people get 20 prizes" "$(q "select count(*)||'/'||sum(amount) from prizes where player_id is not null")" "20/2400"
ok "host-set relationship cannot be changed" "$(q "select count(*) from players where relation='Inaanak'")" 19
C=$(q "select verify_code from players where seq=1")
ok "verify code finds the record, with dashes" "$(anon "select verify_gift('${C:0:4}-${C:4:4}-${C:8:4}')->>'nickname'")" Kid0
ok "wrong code finds nothing" "$(anon "select verify_gift('000000000000')")" ""
P=$(q "select id from players where seq=1")
denied "other host cannot mark given" as $B "select set_given('$P',true)"
as $A "select set_given('$P',true)"; ok "host marks given" "$(q "select given_at is not null from players where id='$P'")" t
W=$(q "with g as (insert into games(owner,host_name) select '$A','odds' from generate_series(1,1) returning id) select id from g")
q "update games set expires_at=now()-interval '1 day' where id='$G'"
ok "expired link closes" "$(anon "select get_invite('$T')")" ""
as $A "select delete_game('$W')"; 
# Registration
EV=$(as $A "select create_event('Ninong Test','Hi')")
ET=$(q "select token from events where id='$EV'")
reg(){ anon "select register('$ET','$1','$2')"; }
count(){ anon "select public_counts()->>'$1'"; }
P0=$(count participants)
ok "counter shows only two totals" "$(anon "select string_agg(k, ',' order by k) from jsonb_object_keys(public_counts()) k")" hosts,participants
ok "counter counts host accounts" "$(count hosts)" 2
ok "counter counts typed names" "$P0" "$(q "select count(*) from players")"
R1=$(reg Bunso Inaanak); R2=$(reg Totoy Inaanak); R3=$(reg Ana Kawork); R4=$(reg Extra Inaanak)
id(){ q "select id from registrants where token='$1'"; }
I1=$(id $R1); I2=$(id $R2); I3=$(id $R3); I4=$(id $R4)
open(){ as "$1" "select open_registered_game('$EV','$2','{$3}','[{\"qty\":$4,\"amount\":100}]')"; }
denied "guest cannot read registrants" anon "select * from registrants"
denied "guest cannot list registered people" anon "select event_detail('$EV')"
denied "guest cannot create a registration link" anon "select create_event('X','')"
ok "other host cannot see registered people" "$(as $B "select event_detail('$EV')")" ""
denied "other host cannot open a game" open $B Inaanak "$I1" 1
denied "other host cannot remove a person" as $B "select remove_registrant('$I1')"
denied "other host cannot change a relationship" as $B "select set_registrant_relation('$I1','Anak')"
denied "other host cannot close registration" as $B "select set_event_open('$EV',false)"
denied "other host cannot delete the link" as $B "select delete_event('$EV')"
denied "made-up relationship cannot register" reg Joe Boss
denied "blank name cannot register" reg "   " Inaanak
denied "wrong link cannot register" anon "select register('nope','Joe','Friend')"
ok "waiting person has no gift yet" "$(anon "select get_invite('$R1')")" ""
ok "waiting person sees own registration" "$(anon "select get_registration('$R1')->>'nickname'")" Bunso
ok "counter counts registered people" "$(count participants)" $((P0+4))
denied "nobody picked is refused" open $A Inaanak "" 1
denied "prizes must match picked people" open $A Inaanak "$I1,$I2" 3
denied "wrong category is refused" open $A Inaanak "$I1,$I3" 2
ok "failed openings leave nobody playing" "$(q "select count(*) from registrants where player_id is not null")" 0
for i in $(seq 1 6); do open $A Inaanak "$I1,$I2" 2 2>/dev/null & done > /tmp/pm_open; wait
ok "6 simultaneous openings make one game" "$(wc -l < /tmp/pm_open)" 1
ok "playing people count once" "$(count participants)" $((P0+4))
ok "picked person can play on the same link" "$(anon "select get_invite('$R1')->>'nickname'")" Bunso
ok "second person keeps own link" "$(anon "select get_invite('$R2')->>'nickname'")" Totoy
ok "person not picked keeps waiting" "$(anon "select coalesce(get_invite('$R4')->>'nickname','none')")$(anon "select get_registration('$R4')->>'nickname'")" noneExtra
ok "picked person opens a gift" "$(anon "select open_gift('$R1',3,null)->>'amount'")" 100
denied "playing person cannot be removed" as $A "select remove_registrant('$I1')"
as $A "select set_registrant_relation('$I4','Friend')"
ok "relationship can be corrected" "$(q "select relation from registrants where id='$I4'")" Friend
as $A "select set_event_open('$EV',false)"; denied "closed registration refuses people" reg Late Friend
as $A "select set_event_open('$EV',true)"
q "insert into registrants(event_id,nickname,relation) select '$EV','n','Friend' from generate_series(1,293)"
for i in $(seq 1 12); do reg "Rush$i" Friend 2>/dev/null & done > /dev/null; wait
ok "300 person limit holds in a rush" "$(q "select count(*) from registrants where event_id='$EV'")" 300
as $A "select delete_event('$EV')"
ok "deleting the link keeps opened games" "$(anon "select get_invite('$R1')->>'amount'")" 100
echo "ALL PASSED"
