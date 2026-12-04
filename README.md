# GPR Sportradio – sportdata (Amplify Gen 2)

Haalt voetbal- en F1-data op bij API-Sports, bewaart die in S3 en levert JSON en RSS aan het CMS.
Alles (functies, schema's, buckets, CloudFront, API-URL) staat in de map `amplify/` en wordt door Amplify
bij elke push naar GitHub automatisch uitgerold.

```
Schema's ──▶ 4 ophaal-functies ──▶ API-Sports (voetbal, F1)
                  │
                  ├──▶ S3 data-bucket (JSON, RSS, status)      ◀── api-functie (Function URL) ◀── CMS (x-api-key)
                  └──▶ S3 media-bucket (logo's, foto's) ──▶ CloudFront ──▶ website
```

## Stappen

### 1. GitHub-repo

Maak op GitHub een **private** repo aan (bijv. `gpr-sportdata`), zonder README. Daarna in deze map:

```bash
git init -b main
git add .
git commit -m "Sportdata voor GPR Sportradio"
git remote add origin git@github.com:<organisatie>/gpr-sportdata.git
git push -u origin main
```

### 2. Amplify-app in de AWS-console

1. Log in op de AWS-console en zet rechtsboven de regio op **Europe (Stockholm) eu-north-1**.
2. Ga naar **AWS Amplify** → **Create new app** → **GitHub** → geef Amplify toegang tot de repo.
3. Kies de repo `gpr-sportdata` en branch `main`.
4. Amplify herkent een Gen 2-backend en gebruikt `amplify.yml` uit de repo. Laat de build-instellingen zoals ze zijn.
5. Service role: laat Amplify een nieuwe rol aanmaken.
6. **Save and deploy**.

### 3. Secrets instellen

Zodra de app bestaat: app → **Hosting** → **Secrets** → **Manage secrets**, voor alle branches:

| Naam | Waarde |
|---|---|
| `APISPORTS_KEY` | je API-Sports-key |
| `CMS_API_KEY` | een lange willekeurige reeks, bijv. uitvoer van `openssl rand -hex 32`. Deze zet je ook in het CMS. |

Is de eerste build mislukt omdat de secrets nog niet bestonden, start dan in de branch opnieuw: **Redeploy this version**.

### 4. Adressen opzoeken

Na een geslaagde build: app → branch `main` → **Deployed backend resources** → download `amplify_outputs.json`.
Onder `custom` staan:

- `apiUrl` – de basis-URL voor het CMS
- `mediaBaseUrl` – het CloudFront-adres van de afbeeldingen

(Dezelfde waarden staan als outputs `ApiUrl` en `MediaBaseUrl` in CloudFormation.)

### 5. Eerste keer vullen

De schema's starten vanzelf (voetbal 03:00 en 10:00 UTC, F1 03:20 UTC). Om niet te wachten:
Lambda-console → functie met `football-daily` in de naam → tabblad **Test** → event `{}` → **Test**. Daarna hetzelfde voor `f1-daily`.
Dat duurt een tot drie minuten.

### 6. Controleren

```bash
curl -H "x-api-key: <CMS_API_KEY>" "<apiUrl>football/competitions"   # onder "unresolved": niet gevonden competities
curl -H "x-api-key: <CMS_API_KEY>" "<apiUrl>football?format=rss"
curl -H "x-api-key: <CMS_API_KEY>" "<apiUrl>status"
```

Staat er iets onder `unresolved`? Pas de naam aan in `amplify/shared/config/competitions.ts`, commit en push: Amplify rolt het zelf uit.

### 7. Optioneel: eigen domein voor afbeeldingen (bijv. media.gpr-sportradio.nl)

1. Vraag in **AWS Certificate Manager**, regio **US East (N. Virginia) us-east-1**, een publiek certificaat aan voor `media.gpr-sportradio.nl` en valideer het via DNS.
2. Amplify → app → **Hosting** → **Environment variables**: `MEDIA_DOMAIN` = `media.gpr-sportradio.nl`, `MEDIA_CERT_ARN` = het ARN van het certificaat.
3. Redeploy. Maak daarna bij je DNS-beheerder een CNAME `media` → het CloudFront-adres (`d….cloudfront.net`, zie CloudFront-console).

### 8. Later: alleen vanaf het vaste IP van het CMS

Amplify → **Hosting** → **Environment variables**: `ALLOWED_IPS` = `203.0.113.10` (meerdere met komma's) → redeploy.
De `x-api-key` blijft daarnaast verplicht.

## Endpoints

Alle calls: `GET`, header `x-api-key`. `format=json` (standaard) of `format=rss`.

| Endpoint | Inhoud | RSS |
|---|---|---|
| `/football` | Bulletin voetbal: live tussenstanden, uitslagen met doelpuntenmakers en rode kaarten, programma komende 48 uur, top 5 van de stand | ja |
| `/f1` | Bulletin F1: programma raceweekend, uitslagen per sessie, startopstelling, stand WK | ja |
| `/football/competitions` | Competities met league-id, seizoen en dekking; plus niet-gevonden competities | nee |
| `/football/fixtures` | Programma en uitslagen. Filters: `competition=eredivisie[,knvb-beker]`, `from`/`to` (YYYY-MM-DD), `status=live\|finished\|upcoming`, `team=ajax` | ja |
| `/football/standings?competition=eredivisie` | Stand | nee |
| `/football/topscorers?competition=eredivisie` | Top 20 topscorers | nee |
| `/f1/calendar`, `/f1/standings` | Kalender per raceweekend; coureurs en constructeurs | nee |
| `/f1/results?session=latest\|<id>`, `/f1/grid?race=latest\|<id>` | Uitslag van een sessie; startopstelling | nee |
| `/status` | Laatste runs en quotumstand per API | nee |

## Schema's en quotum

| Functie | Wanneer (UTC) | API-calls |
|---|---|---|
| football-daily | 03:00 en 10:00 | ca. 90 per run |
| football-live | elke minuut, maar alleen calls als er een wedstrijd bezig is of binnen 5 min begint | 1 per 20 lopende wedstrijden per minuut, + stand na afloop en elk uur |
| f1-daily | 03:20 | 3 |
| f1-watch | elke 10 minuten, alleen calls tijdens en kort na een sessie | ca. 100 per raceweekend |

Onder 20% van het dagquotum stoppen de gewone calls en draait voetbal-live elke 5 minuten; onder 5% stopt alles tot de volgende dag.

## Ontwikkelen

```bash
npm ci
npm test            # tests met nepantwoorden in de vorm van de API-Sports-documentatie
npx ampx sandbox    # eigen test-omgeving in je AWS-account (secrets: npx ampx sandbox secret set APISPORTS_KEY)
```

## Verwijderen

App verwijderen in de Amplify-console verwijdert functies, schema's en CloudFront. De twee buckets blijven bewust staan; verwijder die met de hand als dat de bedoeling is.
