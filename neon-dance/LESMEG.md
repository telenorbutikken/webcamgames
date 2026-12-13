# Neon Dans – webkamera-dansespill

Kopier neonfiguren – webkameraet gir deg poeng. Alt kjører i nettleseren (kameraet lastes aldri opp).

## Legg ut på Netlify
1. Gå til https://app.netlify.com/drop
2. Dra hele mappen `dansespill` (eller pakk ut zip-filen først) inn i vinduet.
3. Åpne https-adressen du får, trykk START og tillat kamera.

## Test lokalt
    cd dansespill
    python3 -m http.server 8000
Åpne http://localhost:8000 (kameraet virker ikke hvis du åpner index.html direkte som fil).

## Mac-tips
Får du ikke kamerabilde: Systeminnstillinger → Personvern og sikkerhet → Kamera → slå på Google Chrome.
