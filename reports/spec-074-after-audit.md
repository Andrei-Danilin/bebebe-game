# SPEC-074 after (SPEC-074, final): the layout audit

Run: `PW_FONT=ci npx playwright test tests/layout-audit.spec.js` (TEXT_TEST_SCALE 1.15 as the audit sets it). Role sizes (CSS px phone / UI px desktop): main 22/24, normal 16/20, small 15/16, homePlay 26/34, homeSub 20/26.

**No failures** at any checked size or language.


## The whole table (size | screen | language | button | what)

```
# phone
# phone, pixel ratio 2
# phone, pixel ratio 3
# desktop
# online phone
# online phone, pixel ratio 3
# online desktop
```
