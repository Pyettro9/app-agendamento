export type MapMarker = { id: string; lat: number; lng: number; title: string; subtitle?: string };

// Servidor de "azulejos" do mapa. Para produção com muito acesso, use um provedor
// (MapTiler, Stadia, etc.) e coloque a URL em EXPO_PUBLIC_MAP_TILES.
const TILES = process.env.EXPO_PUBLIC_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Página HTML com Leaflet. Ao tocar num marcador envia postMessage(id). */
export function buildMapHtml(markers: MapMarker[], zoom = 15): string {
  const data = JSON.stringify(markers.map((m) => ({ ...m, title: esc(m.title), subtitle: m.subtitle ? esc(m.subtitle) : '' })));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#m{height:100%;margin:0;padding:0}.leaflet-popup-content{font:14px system-ui,sans-serif}</style>
</head><body><div id="m"></div><script>
var markers=${data};
var map=L.map('m',{zoomControl:true,attributionControl:true});
L.tileLayer(${JSON.stringify(TILES)},{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
function send(id){
  try{ if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(id)} else {window.parent.postMessage({mapMarker:id},'*')} }catch(e){}
}
var pts=[];
markers.forEach(function(m){
  var mk=L.marker([m.lat,m.lng]).addTo(map);
  var html='<b>'+m.title+'</b>'+(m.subtitle?'<br/>'+m.subtitle:'');
  if(markers.length>1){html+='<br/><a href="#" onclick="send(\\''+m.id+'\\');return false;">Ver detalhes</a>'}
  mk.bindPopup(html);
  pts.push([m.lat,m.lng]);
});
if(pts.length===1){map.setView(pts[0],${zoom});}
else if(pts.length>1){map.fitBounds(pts,{padding:[30,30]});}
else {map.setView([-14.2,-51.9],4);}
</script></body></html>`;
}
