(function(){
var $=function(i){return document.getElementById(i)};
function f(n){return "FCFA "+Math.round(n).toLocaleString("en-US")}
function calc(){
var rent=Math.max(0,parseFloat($("rent").value)||0),v=$("pkg").value,p=v==="8"?.08:.10,fee=rent*p;
$("r1").textContent=f(rent);$("r2").textContent=f(fee);$("r3").textContent=f(rent-fee);
$("n").textContent=v==="10p"?"Before add-on fees and other agreed deductions.":"Before other agreed deductions such as approved repairs."}
$("rent").addEventListener("input",calc);$("pkg").addEventListener("change",calc);calc();

function route(){
var h=location.hash,p=(h==="#portal"||h==="#register");
$("site").hidden=p;$("portal").hidden=!p;
document.title=p?"HavenKey Portal":"HavenKey Property Management | Buea, Cameroon";
var t=h.length>1&&document.getElementById(h.slice(1));
if(t)t.scrollIntoView();else if(p)window.scrollTo(0,0);}
window.addEventListener("hashchange",route);window.addEventListener("load",route);route();
})();
