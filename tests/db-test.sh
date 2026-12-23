#!/bin/bash
# Tests the prize logic and access rules on a throwaway local database.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=pamasko_test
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
as $A "select delete_game('$W')"; echo "ALL PASSED"
