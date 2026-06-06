# Daily DB Backup Plan — Supabase → Google Drive

**Status:** Planned (not yet implemented)
**Cost:** Free (GitHub Actions + Google Drive 15GB)
**Schedule:** Daily 03:00 Thailand time (20:00 UTC)

---

## Architecture

```
Supabase DB → pg_dump → GitHub Actions → Google Drive
```

- Retain: 30 days of backups
- Format: PostgreSQL custom format (`.dump`)
- Manual trigger: available via Actions tab

---

## Prerequisites

### 1. Google Service Account

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create project → Enable **Google Drive API**
3. IAM & Admin → Service Accounts → Create → Download JSON key
4. Create a folder in Google Drive
5. Share folder to service account email with **Editor** access

### 2. GitHub Secrets

Add these in repo → Settings → Secrets → Actions:

| Secret | Value |
|--------|-------|
| `DATABASE_URL` | Supabase connection string (Transaction mode pooler) |
| `GDRIVE_CREDENTIALS` | Full JSON content of service account key |
| `GDRIVE_FOLDER_ID` | Google Drive folder ID (from folder URL) |

---

## Implementation

Create `.github/workflows/db-backup.yml`:

```yaml
name: Daily DB Backup

on:
  schedule:
    - cron: '0 20 * * *'
  workflow_dispatch:

jobs:
  backup:
    runs-on: ubuntu-latest

    steps:
      - name: Install deps
        run: |
          sudo apt-get install -y postgresql-client python3-pip
          pip install PyDrive2

      - name: Dump database
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
        run: |
          DATE=$(date +'%Y-%m-%d')
          pg_dump "$DATABASE_URL" \
            --no-acl --no-owner \
            --format=custom \
            -f "backup_${DATE}.dump"
          echo "BACKUP_FILE=backup_${DATE}.dump" >> $GITHUB_ENV

      - name: Upload to Google Drive
        env:
          GDRIVE_CREDENTIALS: ${{ secrets.GDRIVE_CREDENTIALS }}
          GDRIVE_FOLDER_ID: ${{ secrets.GDRIVE_FOLDER_ID }}
        run: |
          echo "$GDRIVE_CREDENTIALS" > /tmp/creds.json
          python3 << 'EOF'
          import os
          from pydrive2.auth import GoogleAuth
          from pydrive2.drive import GoogleDrive

          gauth = GoogleAuth()
          gauth.settings['client_config_backend'] = 'service'
          gauth.settings['service_config'] = {
              'client_json_file_path': '/tmp/creds.json',
              'client_user_email': '',
          }
          gauth.ServiceAuth()

          drive = GoogleDrive(gauth)
          file_name = os.environ['BACKUP_FILE']
          folder_id = os.environ['GDRIVE_FOLDER_ID']

          f = drive.CreateFile({
              'title': file_name,
              'parents': [{'id': folder_id}]
          })
          f.SetContentFile(file_name)
          f.Upload()
          print(f"Uploaded: {file_name}")
          EOF

      - name: Cleanup old backups (keep 30 days)
        env:
          GDRIVE_CREDENTIALS: ${{ secrets.GDRIVE_CREDENTIALS }}
          GDRIVE_FOLDER_ID: ${{ secrets.GDRIVE_FOLDER_ID }}
        run: |
          echo "$GDRIVE_CREDENTIALS" > /tmp/creds.json
          python3 << 'EOF'
          import os
          from datetime import datetime, timedelta
          from pydrive2.auth import GoogleAuth
          from pydrive2.drive import GoogleDrive

          gauth = GoogleAuth()
          gauth.settings['client_config_backend'] = 'service'
          gauth.settings['service_config'] = {
              'client_json_file_path': '/tmp/creds.json',
              'client_user_email': '',
          }
          gauth.ServiceAuth()

          drive = GoogleDrive(gauth)
          folder_id = os.environ['GDRIVE_FOLDER_ID']
          cutoff = datetime.now() - timedelta(days=30)

          files = drive.ListFile({'q': f"'{folder_id}' in parents and trashed=false"}).GetList()
          for f in files:
              created = datetime.strptime(f['createdDate'][:10], '%Y-%m-%d')
              if created < cutoff:
                  f.Delete()
                  print(f"Deleted old backup: {f['title']}")
          EOF
```

---

## Restore

```bash
pg_restore --clean -d "postgresql://..." backup_2026-06-06.dump
```

---

## Cost Estimate

| Resource | Usage | Limit |
|----------|-------|-------|
| GitHub Actions | ~90 min/month | 2,000 min/month (free) |
| Google Drive | ~30MB × 30 = ~900MB | 15GB (free) |
| Supabase | DB up to 500MB | 500MB (free plan) |
