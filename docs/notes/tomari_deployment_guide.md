# Tài liệu triển khai hệ thống AgriVision AI — `tomari.id.vn`

> Cập nhật: 2026-12-15
> Phạm vi: hạ tầng domain, Cloudflare, Google Cloud (VM), luồng request và các bước deploy.
> Ngày 14/12/2026, staging chạy image registry `39236ddd` qua Cloudflare Access. Xem [nhật ký vận hành](tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) và [kết quả kiểm tra bảo mật](tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend). Ưu tiên xử lý JWT trong log SignalR.
> Production chạy [bản phát hành AGRI-225](../reports/AGRI-225/README.md) trên `tomari.id.vn`. Giữ bí mật trong `.env` và các file cấu hình riêng trên VM.

| Mục đích | Hướng dẫn |
|---|---|
| Kiểm tra dịch vụ đang chạy | [Kiểm tra staging](#kiểm-tra-staging) |
| Cập nhật phiên bản, rollback, khôi phục DB | [Staging](../plans/ci_cd_plan.md#cd-staging) · [Production](../plans/ci_cd_plan.md#production) |
| Cài trên VM mới | [Khởi tạo môi trường mới](#khởi-tạo-môi-trường-mới) |
| Lỗi tunnel, đăng nhập hoặc SSH | [Xử lý sự cố](#12-xử-lý-sự-cố-thường-gặp) |

---

## Mục lục

1. [Tổng quan](#1-tổng-quan)
2. [Các dịch vụ và ứng dụng đã dùng](#2-các-dịch-vụ-và-ứng-dụng-đã-dùng)
3. [Kiến trúc hệ thống](#3-kiến-trúc-hệ-thống)
4. [Luồng hoạt động của một request](#4-luồng-hoạt-động-của-một-request)
5. [Các môi trường](#5-các-môi-trường)
6. [Chi tiết từng thành phần đã cấu hình](#6-chi-tiết-từng-thành-phần-đã-cấu-hình)
7. [Các lớp bảo mật](#7-các-lớp-bảo-mật)
8. [Lệnh vận hành thường dùng](#8-lệnh-vận-hành-thường-dùng)
9. [Quy trình deploy ứng dụng thật](#9-quy-trình-deploy-ứng-dụng-thật)
10. [Chi phí và cảnh báo ngân sách](#10-chi-phí-và-cảnh-báo-ngân-sách)
11. [Trạng thái hiện tại và việc còn lại](#11-trạng-thái-hiện-tại-và-việc-còn-lại)
12. [Xử lý sự cố thường gặp](#12-xử-lý-sự-cố-thường-gặp)

---

## 1. Tổng quan

- **Domain:** `tomari.id.vn`, đăng ký tại Mắt Bão, hết hạn **11/12/2028**.
- **DNS và bảo mật biên:** Cloudflare (gói Free).
- **Máy chủ:** Google Cloud Compute Engine, mỗi môi trường 1 VM ở **Singapore** (`asia-southeast1-a`).
- **Kết nối Internet → VM:** **Cloudflare Tunnel**. VM **không mở port web (80/443)** ra Internet.
- **Ứng dụng:** AgriVision AI chạy bằng Docker Compose với 4 service: Next.js frontend, ASP.NET Core backend, FastAPI AI service (DINOv2-Base KD) và PostgreSQL 16.
- **Lưu ảnh:** Cloudflare R2, kết nối từ backend.

---

## 2. Các dịch vụ và ứng dụng đã dùng

| Dịch vụ / công cụ | Vai trò | Ghi chú |
|---|---|---|
| **Mắt Bão** (`manage.matbao.net`) | Nhà đăng ký tên miền `tomari.id.vn` | Chỉ dùng để gia hạn domain và trỏ nameserver sang Cloudflare. Gia hạn tự động đang **tắt**. |
| **Cloudflare DNS** | Quản lý bản ghi DNS | Nameserver đã chuyển từ `ns1/ns2.matbao.vn` sang Cloudflare. Không chỉnh DNS ở Mắt Bão nữa. |
| **Cloudflare Proxy / SSL** | HTTPS, chứng chỉ tự động, chống DDoS, ẩn IP server | Chứng chỉ Universal SSL miễn phí. |
| **Cloudflare Tunnel** (`cloudflared`) | Đường hầm mã hóa từ VM ra Cloudflare | 2 tunnel: `tomari-staging`, `tomari-prod`. |
| **Cloudflare Zero Trust – Access** | Bắt đăng nhập trước khi vào staging | Đăng nhập bằng One-time PIN qua email, chỉ thành viên nhóm. |
| **Cloudflare R2** | Hai bucket riêng cho ảnh và backup | API đọc/ghi ảnh riêng tư. Script backup gửi bản mã age vào `agrivision-backups-staging`. |
| **GitHub Actions** | Kiểm tra CI và Testcase, build image trên runner | [Staging CD](../../.github/workflows/staging.yml) xác minh SHA trước và sau build. |
| **Google Workload Identity Federation** | Đổi token OIDC lấy quyền ngắn hạn | Job publish sử dụng tài khoản `tomari-publisher`. |
| **Google Artifact Registry** | Kho Docker `tomari` tại Singapore | Tag bất biến theo SHA Git. VM có quyền đọc. |
| **Google Cloud – Compute Engine** | Chạy VM | 2 project: `tomari-prod`, `tomari-staging`. |
| **Google Cloud – IAP** (Identity-Aware Proxy) | SSH vào VM mà không mở port 22 ra Internet | `gcloud compute ssh ... --tunnel-through-iap`. |
| **Google Cloud – Snapshot schedule** | Backup ổ đĩa VM hằng ngày | 02:00 giờ VN, giữ 7 ngày. |
| **Google Cloud – Billing Budgets** | Cảnh báo chi phí | prod: 2.000.000 đ/tháng, staging: 1.000.000 đ/tháng. |
| **Google Cloud Shell** | Terminal trên trình duyệt để chạy `gcloud` | Không cần cài gcloud trên máy cá nhân. |
| **Ubuntu 24.04 LTS** | Hệ điều hành VM | Không nâng lên 26.04 khi chưa cần. |
| **Docker Engine + Docker Compose** | Chạy các service dạng container | Docker 29.x, Compose v5.x (cần ≥ v2.24 để dùng `!reset`). |
| **`traefik/whoami`** | Container test tạm thời | Dùng để kiểm tra tunnel. Đã gỡ khỏi staging và production. |

---

## 3. Kiến trúc hệ thống

### 3.1. Sơ đồ tổng thể

```mermaid
flowchart LR
    U[Người dùng<br/>trình duyệt] -->|HTTPS| CF

    subgraph CF[Cloudflare edge]
        DNS[DNS tomari.id.vn]
        WAF[SSL / WAF / chống DDoS]
        ACC[Access<br/>chỉ staging]
        RR[Redirect www → root]
    end

    CF -->|Tunnel mã hóa<br/>VM tự kết nối ra| CLD

    subgraph GCP[Google Cloud VM - Docker Compose]
        CLD[cloudflared]
        FE[frontend<br/>Next.js :3000]
        BE[backend<br/>ASP.NET Core :8080]
        AI[ai-service<br/>FastAPI :8000<br/>DINOv2-Base KD]
        DB[(postgres:16)]
        DB -->|pg_dump| Backup[backup-postgres.sh trên VM · mã hóa bằng age]
        CLD --> FE
        FE -->|proxy /api/*| BE
        BE --> AI
        BE --> DB
    end

    BE -->|lưu / đọc ảnh| R2[(Cloudflare R2)]
    RUN[GitHub Actions · OIDC/WIF] -->|Push| GAR[(Artifact Registry · tomari)]
    GAR -->|Pull từ VM staging| GCP
    Backup -->|rclone| BR[(R2 · backup staging)]
    DEV[Lập trình viên] -->|SSH qua IAP| GCP
```

### 3.2. Sơ đồ dạng chữ

```
Người dùng
   │ HTTPS (https://tomari.id.vn)
   ▼
Cloudflare edge ── DNS, SSL, WAF, DDoS, Access (staging), Redirect www
   │ Cloudflare Tunnel (kết nối do VM chủ động mở ra ngoài)
   ▼
VM trên Google Cloud (không mở port 80/443)
 ├─ cloudflared ──► frontend (Next.js :3000)   ← điểm vào duy nhất
 │                     │ proxy /api/*
 │                     ▼
 │                  backend (ASP.NET Core :8080) ──► Cloudflare R2 (ảnh)
 │                     │            │
 │                     ▼            ▼
 │              ai-service      postgres:16
 │              (FastAPI :8000) (chỉ trong mạng Docker)
 └─ Lập trình viên SSH vào qua Google IAP (dải 35.235.240.0/20)
```

### 3.3. Mạng Docker bên trong VM

Chỉ `cloudflared` nói chuyện với Cloudflare, và chỉ `frontend` nhận traffic từ `cloudflared`. Các service còn lại không có đường vào từ bên ngoài.

```mermaid
flowchart TB
    subgraph VM["VM: tomari-prod-vm / tomari-staging-vm"]
        subgraph NET["Mạng Docker nội bộ (không publish port ra ngoài)"]
            CLD["cloudflared"]
            FE["frontend :3000<br/>Next.js"]
            BE["backend :8080<br/>ASP.NET Core"]
            AI["ai-service :8000<br/>FastAPI + DINOv2-Base KD"]
            DB[("postgres :5432<br/>volume postgres_data")]
        end
        CK[/"ai/models/checkpoints<br/>(mount chỉ đọc)"/]
        ENV[/".env (chmod 600)"/]
    end

    CF(["Cloudflare edge"]) <-->|"Tunnel, VM mở kết nối ra"| CLD
    CLD -->|"http://frontend:3000"| FE
    FE -->|"/api/* proxy"| BE
    BE -->|"http://ai-service:8000"| AI
    BE -->|"Host=postgres"| DB
    BE -->|"HTTPS"| R2[("Cloudflare R2")]
    CK -.-> AI
    ENV -.-> BE
    ENV -.-> CLD
```

### 3.4. Vì sao dùng Cloudflare Tunnel thay vì mở port?

| Mở port 80/443 trên VM | Cloudflare Tunnel |
|---|---|
| Lộ IP thật, kẻ tấn công có thể bỏ qua Cloudflare | IP gốc không nhận kết nối web từ bên ngoài |
| Phải tự cài và gia hạn chứng chỉ SSL trên VM | Cloudflare lo SSL, tunnel đã được mã hóa |
| Phải giữ firewall cho dải IP Cloudflare luôn đúng | Firewall chỉ cần mở SSH qua IAP |

---

### 3.5. Phát hành và triển khai image

Kho Docker staging là `asia-southeast1-docker.pkg.dev/tomari-staging/tomari`. Mỗi bản gồm `backend`, `ai-service` và `frontend`, cùng tag SHA Git đủ 40 ký tự. Digest SHA-256 xác định nội dung từng image. Checkpoint AI được mount riêng trên VM.

```mermaid
sequenceDiagram
    participant Repo as GitHub Git
    participant GH as GitHub Actions
    participant G as Google WIF
    participant R as Artifact Registry
    participant VM as staging.py trên VM
    participant B as R2 backup
    GH->>GH: Kiểm tra gate, build, xác minh lại SHA
    GH->>G: OIDC từ environment staging
    G-->>GH: Token ngắn hạn cho tomari-publisher
    GH->>R: Push backend rồi ai-service
    GH->>R: Push frontend cuối cùng
    R-->>GH: Digest từng image
    VM->>Repo: Cron kiểm tra SHA main mỗi 5 phút
    opt SHA mới
        VM->>R: Kiểm tra manifest frontend theo SHA
        opt Manifest frontend đã có
            VM->>R: Pull bằng quyền Reader
            R-->>VM: Ba image cùng SHA
            VM->>B: Gửi bản dump đã mã hóa
            B-->>VM: Đọc lại để kiểm tra SHA-256
            VM->>VM: Thay AI, backend, frontend và kiểm tra proxy
        end
    end
```

- **Ghi image.** Pool `tomari-github` và provider `github-actions` giới hạn quyền theo repo, nhánh, environment và workflow. Runner ghi image bằng quyền Writer, không SSH vào VM. Tag frontend xuất hiện cuối để VM biết khi nào có thể bắt đầu tải bản mới.
- **Đọc image.** Docker trên VM dùng credential helper `gcloud` với tài khoản Compute Engine có quyền Reader. Lệnh `update` kiểm tra đầu `main` và tải image. Cron được đặt lịch 5 phút một lần. Lượt kiểm tra đầu thấy SHA không đổi.
- **Phục hồi.** `active.json` chọn image cho Compose. `previous.json` lưu phiên bản trước, `local-images.json` giữ ID bản build tại VM. Mỗi lượt rollback thủ công tạo backup, thay frontend → backend → AI và giữ `paused`. Xem [quy trình kiểm tra trước khi tiếp tục](../plans/ci_cd_plan.md#cập-nhật-và-rollback).

---

## 4. Luồng hoạt động của một request

### 4.1. Người dùng mở trang production

1. Trình duyệt hỏi DNS `tomari.id.vn`. Cloudflare trả về IP của Cloudflare, **không phải IP của VM**.
2. Trình duyệt kết nối HTTPS tới Cloudflare (máy chủ gần nhất, thường là Singapore `SIN`).
3. Cloudflare áp dụng SSL, WAF, chống bot và DDoS.
4. Nếu người dùng vào `www.tomari.id.vn`, Redirect Rule trả về `301` chuyển sang `https://tomari.id.vn`.
5. Cloudflare tìm route của tunnel `tomari-prod`: `tomari.id.vn` → `http://frontend:3000`.
6. Request đi qua tunnel vào container `cloudflared` trên VM, rồi tới container `frontend`.
7. Next.js render trang. Các lời gọi `/api/*` được Next.js proxy sang `backend:8080`.
8. Backend xử lý:
   - Đọc/ghi dữ liệu trong `postgres`.
   - Với yêu cầu chẩn đoán: gửi ảnh tới `ai-service:8000` (DINOv2-Base KD). Nếu ảnh không phải cây cà chua, service trả `422 UNSUPPORTED_SPECIES`.
   - Ảnh của người dùng đã đăng nhập được lưu vào Cloudflare R2, hết hạn sau 30 ngày. Ảnh của khách lưu trong bộ nhớ, hết hạn sau 1 giờ.
9. Response đi ngược lại: backend → frontend → cloudflared → Cloudflare → người dùng.

```mermaid
sequenceDiagram
    autonumber
    actor U as Người dùng
    participant CF as Cloudflare edge
    participant CLD as cloudflared (VM)
    participant FE as frontend (Next.js)
    participant BE as backend (ASP.NET)
    participant AI as ai-service (FastAPI)
    participant DB as postgres
    participant R2 as Cloudflare R2

    U->>CF: DNS + HTTPS tomari.id.vn
    alt Truy cập www.tomari.id.vn
        CF-->>U: 301 chuyển về https://tomari.id.vn
    end
    CF->>CF: SSL, WAF, chống bot/DDoS
    CF->>CLD: Gửi request qua Tunnel
    CLD->>FE: http://frontend:3000
    FE->>BE: Proxy /api/predict (kèm ảnh)
    BE->>AI: Gửi ảnh chẩn đoán
    alt Không phải cây cà chua
        AI-->>BE: 422 UNSUPPORTED_SPECIES
    else Là cây cà chua
        AI-->>BE: Kết quả bệnh + độ tin cậy
    end
    BE->>DB: Lưu lịch sử dự đoán
    opt Người dùng đã đăng nhập
        BE->>R2: Lưu ảnh (hết hạn 30 ngày)
    end
    BE-->>FE: JSON kết quả
    FE-->>CLD: HTML / JSON
    CLD-->>CF: Qua Tunnel
    CF-->>U: HTTPS response
```

Đường dẫn `/api/predict` trong sơ đồ chỉ minh họa. Xem route thật trong backend.

### 4.2. Thành viên nhóm mở trang staging

1. Mở `https://staging.tomari.id.vn`.
2. **Cloudflare Access** chặn lại và hiện trang đăng nhập (`<team>.cloudflareaccess.com`).
3. Nhập email. Chỉ email nằm trong policy `team-members` mới nhận được mã OTP.
4. Nhập mã OTP. Cloudflare cấp cookie phiên, hiệu lực **24 giờ**.
5. Từ đây luồng đi giống production, nhưng qua tunnel `tomari-staging` vào VM staging.

Đã kiểm tra thực tế ngày 2026-12-11, khi VM đang tắt: trang hỏi email → nhập mã OTP → **rồi mới** ra lỗi 1033. Như vậy Access đã chặn đúng trước khi request tới tunnel.

```mermaid
sequenceDiagram
    autonumber
    actor M as Thành viên nhóm
    participant CF as Cloudflare edge
    participant ACC as Cloudflare Access
    participant MAIL as Hộp thư email
    participant T as Tunnel tomari-staging
    participant VM as tomari-staging-vm

    M->>CF: https://staging.tomari.id.vn
    CF->>ACC: Có cookie phiên Access hợp lệ?
    alt Chưa có cookie
        ACC-->>M: Trang đăng nhập, hỏi email
        M->>ACC: Nhập email
        alt Email nằm trong policy team-members
            ACC->>MAIL: Gửi mã OTP
            M->>ACC: Nhập mã OTP
            ACC-->>M: Cấp cookie phiên (24 giờ)
        else Email ngoài danh sách
            ACC-->>M: Không gửi mã, từ chối truy cập
        end
    end
    CF->>T: Chuyển request vào tunnel
    alt VM đang chạy
        T->>VM: cloudflared → frontend
        VM-->>M: Trang staging
    else VM đang tắt
        T-->>M: Error 1033 (không có connector)
    end
```

### 4.3. Lập trình viên SSH vào VM

1. Chạy `gcloud compute ssh <VM> --tunnel-through-iap` (trong Cloud Shell).
2. Google kiểm tra quyền IAM của tài khoản Google.
3. Kết nối đi từ dải IP của IAP (`35.235.240.0/20`) tới port 22 của VM. Đây là dải duy nhất firewall cho phép.

```mermaid
sequenceDiagram
    autonumber
    actor D as Lập trình viên
    participant CS as Google Cloud Shell
    participant IAM as Google IAM / OS Login
    participant IAP as Identity-Aware Proxy
    participant FW as VPC firewall
    participant VM as VM

    D->>CS: gcloud compute ssh ... --tunnel-through-iap
    CS->>IAM: Tài khoản có quyền vào VM?
    IAM-->>CS: Cho phép
    CS->>IAP: Mở tunnel TCP tới port 22
    IAP->>FW: Kết nối từ 35.235.240.0/20
    FW->>VM: Rule allow-ssh-iap: cho qua
    VM-->>D: Shell
    Note over FW,VM: SSH từ IP khác trên Internet bị chặn
```

### 4.4. Header quan trọng khi ứng dụng đứng sau Cloudflare

Kết quả kiểm tra bằng container `whoami`:

| Header / giá trị | Ý nghĩa |
|---|---|
| `RemoteAddr: 172.18.0.x` | IP của container `cloudflared`, **không phải** IP người dùng |
| `Cf-Connecting-Ip` | **IP thật** của người dùng |
| `X-Forwarded-For` | IP thật (chuỗi proxy) |
| `X-Forwarded-Proto: https` | Người dùng truy cập bằng HTTPS |
| `Cf-Ray: ...-SIN` | Mã request, đi qua Cloudflare Singapore |

Backend cần đọc IP thật từ `CF-Connecting-IP`. Xem mục 11, phần việc còn lại.

---

## 5. Các môi trường

| | Production | Staging | Dev |
|---|---|---|---|
| URL | `https://tomari.id.vn` (`www` chuyển về root) | `https://staging.tomari.id.vn` | Chạy `localhost` trên máy dev (chưa có server) |
| Truy cập | Công khai | Chỉ thành viên nhóm (Cloudflare Access) | — |
| GCP project | `tomari-prod` | `tomari-staging` | — |
| VM | `tomari-prod-vm` | `tomari-staging-vm` | — |
| Loại máy | `e2-standard-2` (2 vCPU, 8 GB) | `e2-medium` (2 vCPU dùng chung, 4 GB) | — |
| Ổ đĩa | 40 GB `pd-balanced` | 40 GB `pd-balanced` | — |
| Zone | `asia-southeast1-a` | `asia-southeast1-a` | — |
| Cloudflare Tunnel | `tomari-prod` | `tomari-staging` | — |
| Ngân sách | 2.000.000 đ/tháng | 1.000.000 đ/tháng | — |

```mermaid
flowchart LR
    subgraph CFZ["Cloudflare: zone tomari.id.vn"]
        P1["tomari.id.vn"]
        P2["www.tomari.id.vn"]
        S1["staging.tomari.id.vn"]
        RR{{"Redirect 301"}}
        ACC{{"Access: team-members<br/>OTP email"}}
        T1["Tunnel tomari-prod"]
        T2["Tunnel tomari-staging"]
        P2 --> RR --> P1
        P1 --> T1
        S1 --> ACC --> T2
    end

    subgraph GP["GCP project: tomari-prod"]
        V1["tomari-prod-vm<br/>e2-standard-2 · 8 GB"]
    end
    subgraph GS["GCP project: tomari-staging"]
        V2["tomari-staging-vm<br/>e2-medium · 4 GB"]
    end
    subgraph LOC["Máy lập trình viên"]
        L["localhost (dev)"]
    end

    T1 --> V1
    T2 --> V2
```

Tách project riêng cho mỗi môi trường để quyền, chi phí và dữ liệu độc lập. Nếu lộ key của staging thì prod không bị ảnh hưởng.

---

## 6. Chi tiết từng thành phần đã cấu hình

### 6.1. Mắt Bão

- Domain `tomari.id.vn`: trạng thái *Đang sử dụng*, bản khai *Đã duyệt*.
- **Name Server:** đã chuyển sang *Name Server tùy chỉnh*, dùng 2 nameserver do Cloudflare cấp.
- Các tab *Bản ghi DNS*, *Cấu hình về Hosting* và *Email* ở Mắt Bão **không còn tác dụng** sau khi chuyển nameserver.
- **Bảo mật DNS (DNSSEC):** chưa đăng ký, không bắt buộc.

### 6.2. Cloudflare – domain `tomari.id.vn`

- Gói Free, trạng thái **Active**.
- "Registrar: Unknown / TLD not supported" là bình thường: Cloudflare không gia hạn được đuôi `.id.vn`, việc gia hạn vẫn làm ở Mắt Bão.
- Các thiết lập khuyến nghị:
  - SSL/TLS → **Always Use HTTPS**: bật.
  - **Minimum TLS Version**: 1.2.
  - Security → **Bot Fight Mode**: bật.
  - **HSTS**: chỉ bật khi site thật đã chạy ổn định trên HTTPS.
- **Redirect Rule** (khuyến nghị): mẫu "Redirect from WWW to root", `https://www.*` → `https://${1}`, mã `301`, giữ query string.

### 6.3. Cloudflare Tunnel

| Tunnel | Chạy trên | Route (Published application) | Service hiện tại |
|---|---|---|---|
| `tomari-staging` | `tomari-staging-vm` | `staging.tomari.id.vn` | `http://frontend:3000` |
| `tomari-prod` | `tomari-prod-vm` | `tomari.id.vn` | `http://frontend:3000` (AGRI-225). `www` dùng redirect 301 tại edge, ingress dự phòng vẫn là `http://whoami:80`. |

- Khi thêm route, Cloudflare tự tạo bản ghi DNS CNAME trỏ tới `<tunnel-id>.cfargotunnel.com` (có bật proxy).
- Staging dùng `~/agrivision/.env` (quyền `600`) cho connector ứng dụng. Stack thử nghiệm dùng `~/tunnel-test/.env`. **Không commit và không chia sẻ token.** Nếu token bị lộ, bấm *Rotate token* trên Cloudflare rồi cập nhật `.env`.
- Kiểm tra kết nối: trên staging chạy `dc logs --tail 20 cloudflared` theo [mục 8](#kiểm-tra-staging). Thấy các dòng `Registered tunnel connection` (máy chủ `sin..`) là đã kết nối. Trên Cloudflare, Status phải là **Healthy**.

### 6.4. Cloudflare Zero Trust – Access (staging)

- **Application:** Self-hosted, destination `staging.tomari.id.vn`. Cần kiểm tra đúng tên này, không phải `tomari.tomari.id.vn`.
- **Policy `team-members`:** Action `Allow`, Include → Emails (email của các thành viên nhóm).
- **Login method:** One-time PIN, bật *Apply instant authentication*.
- **Session duration:** 24 giờ.
- Production **không** dùng Access vì phải công khai.

### 6.5. Google Cloud

**Firewall (mạng `default` của mỗi project):**

| Rule | Trạng thái | Ý nghĩa |
|---|---|---|
| `default-allow-ssh` (0.0.0.0/0:22) | **Đã xóa** | Không cho SSH trực tiếp từ Internet |
| `default-allow-rdp` | **Đã xóa** | Không dùng RDP |
| `allow-ssh-iap` | Thêm mới | Chỉ cho `tcp:22` từ `35.235.240.0/20` (Google IAP) |
| `default-allow-internal`, `default-allow-icmp` | Giữ nguyên | Mạng nội bộ VPC, ping |
| HTTP/HTTPS | **Không mở** | Traffic web đi qua Cloudflare Tunnel |

**VM** (tạo bằng `gcloud compute instances create`):

- Image `ubuntu-2404-lts-amd64`, đĩa 40 GB `pd-balanced`.
- Shielded VM: Secure Boot, vTPM, Integrity Monitoring.
- `enable-oslogin=TRUE`: SSH theo quyền IAM của tài khoản Google, không quản lý key thủ công.
- VM vẫn có IP public tạm thời để kết nối ra ngoài (pull image, tunnel). Firewall chặn truy cập web trực tiếp, cho phép SSH qua IAP.

**Backup:** resource policy `daily-backup` chụp snapshot ổ đĩa lúc 19:00 UTC (02:00 giờ VN), giữ 7 ngày.

**Lịch tắt/bật VM (chỉ staging):** đã bật resource policy `staging-off-hours` trên `tomari-staging-vm` ngày 18/12/2026 (tắt `00:00`, bật `08:00` giờ `Asia/Ho_Chi_Minh`; `docker` `enabled`, 5 service `restart: always`, chỉ có cron liên tục). Xem lệnh quản trị tại [mục 8](#lịch-tự-động-tắtbật-vm-staging-00000800-giờ-vn).

**Trong VM:**

- Docker Engine và Docker Compose plugin, cài bằng `get.docker.com`.
- User được thêm vào nhóm `docker`.
- Swap 4 GB (`/swapfile`, khai báo trong `/etc/fstab`) để tránh thiếu RAM khi load model.
- Khuyến nghị cài thêm `unattended-upgrades` để tự vá bảo mật.

---

## 7. Các lớp bảo mật

| Lớp | Biện pháp |
|---|---|
| Domain | Khóa tại Mắt Bão. Nameserver ở Cloudflare (có thể bật DNSSEC) |
| Biên (edge) | Cloudflare: HTTPS bắt buộc, TLS ≥ 1.2, WAF, chống DDoS, Bot Fight Mode, giới hạn tần suất tại `/api/predictions` trên toàn zone |
| Truy cập staging | Cloudflare Access, đăng nhập OTP, chỉ email thành viên nhóm |
| Mạng GCP | Không mở port web. SSH chỉ qua IAP. Không có RDP |
| VM | Shielded VM, OS Login, cập nhật bảo mật tự động |
| Ứng dụng | Chỉ `frontend` nhận traffic từ tunnel. `backend`, `ai-service` và `postgres` chỉ ở trong mạng Docker nội bộ. Swagger tắt ở production |
| Bí mật | `.env` trên VM quyền `600`, không commit. Token tunnel và key R2 không đưa vào Git hay chat |
| Tách môi trường | Mỗi môi trường một GCP project và một tunnel riêng |
| Phục hồi | Snapshot ổ đĩa hằng ngày. Bổ sung `pg_dump` định kỳ (xem mục 11) |
| Chi phí | Budget alert cho từng project |

```mermaid
flowchart TB
    A["Request từ Internet"] --> L1
    L1["1 · Cloudflare edge<br/>HTTPS, TLS ≥ 1.2, WAF, DDoS, Bot Fight Mode, rate limit"] --> L2
    L2{"2 · staging?"}
    L2 -- "có" --> L2A["Cloudflare Access<br/>OTP, chỉ team-members"] --> L3
    L2 -- "không (prod)" --> L3
    L3["3 · Cloudflare Tunnel<br/>VM không mở port 80/443"] --> L4
    L4["4 · Mạng Docker nội bộ<br/>chỉ frontend nhận traffic"] --> L5
    L5["5 · Ứng dụng<br/>JWT, rate limit, Swagger tắt ở prod"] --> L6
    L6["6 · Dữ liệu<br/>Postgres nội bộ, R2 private, .env chmod 600"]

    X["SSH của lập trình viên"] --> F1["VPC firewall: chỉ 35.235.240.0/20"] --> F2["IAP + OS Login (IAM)"] --> VM["VM: Shielded VM, cập nhật tự động"]
```

---

## 8. Lệnh vận hành thường dùng

### Hai đường truy cập staging

```mermaid
flowchart LR
    U[Thành viên nhóm] --> A[Cloudflare Access · OTP]
    A --> T[Tunnel staging] --> F[Next.js · 3000]
    F --> B[API · 8080]
    O[Người vận hành] --> I[IAP · SSH]
    I --> L[OS Login] --> D[Docker Compose]
    D -. kiểm tra .-> F
    D -. kiểm tra .-> B
```

### Kiểm tra staging

Trong Cloud Shell, kiểm tra trạng thái VM trước khi kết nối qua IAP.

```bash
gcloud compute instances list --project=tomari-staging
gcloud compute ssh tomari-staging-vm --zone=asia-southeast1-a --tunnel-through-iap --project=tomari-staging
```

Trong phiên SSH, chạy các lệnh chỉ đọc sau. Nếu đã có bản CD, nạp cả override của bản đang chạy.

```bash
cd ~/agrivision || exit 1
state="$HOME/.local/state/tomari-staging"
files=(-f docker-compose.yml -f docker-compose.prod.yml)
if test -f "$state/active.json"; then
  files+=(-f "$state/active.json")
fi
dc() { docker compose -p agrivision "${files[@]}" "$@"; }
dc config -q && dc ps -a
dc logs --tail 20 cloudflared
free -h
df -h /
```

PostgreSQL, AI, backend và frontend cần báo healthy. Kiểm tra tunnel `tomari-staging` trên Cloudflare và route `staging.tomari.id.vn` → `http://frontend:3000`. Nếu có `paused`, đối chiếu image thực tế với `active.json` và [xử lý rollback](../plans/ci_cd_plan.md#cập-nhật-và-rollback) trước khi tiếp tục. Tránh chia sẻ log chưa che token.

### Quản trị VM từ Google Cloud Shell

Chọn đúng project và chỉ chạy lệnh cần dùng. Trước khi dừng VM, xác nhận không có lượt triển khai hoặc backup đang chạy.

**Bật / tắt VM:**

```bash
# Staging
# gcloud compute instances start tomari-staging-vm --zone=asia-southeast1-a --project=tomari-staging
# gcloud compute instances stop  tomari-staging-vm --zone=asia-southeast1-a --project=tomari-staging

# Production
# gcloud compute instances start tomari-prod-vm --zone=asia-southeast1-a --project=tomari-prod
# gcloud compute instances stop  tomari-prod-vm --zone=asia-southeast1-a --project=tomari-prod
```

**Xem trạng thái:**

```bash
gcloud compute instances list --project=tomari-prod
gcloud compute instances list --project=tomari-staging
gcloud compute firewall-rules list --project=tomari-prod
```

**SSH vào VM:**

```bash
gcloud compute ssh tomari-staging-vm --zone=asia-southeast1-a --tunnel-through-iap --project=tomari-staging
gcloud compute ssh tomari-prod-vm    --zone=asia-southeast1-a --tunnel-through-iap --project=tomari-prod
```

**Copy file từ Cloud Shell lên VM:**

```bash
gcloud compute scp "${file:?Đặt biến file trỏ tới tệp cần copy}" tomari-staging-vm:~ --zone=asia-southeast1-a --tunnel-through-iap --project=tomari-staging
```

### Lịch tự động tắt/bật VM staging (00:00–08:00 giờ VN)

Dùng **Compute Engine Instance Schedule** (miễn phí, không gắn cho production) để tự tắt `tomari-staging-vm` lúc `00:00` và bật lại lúc `08:00` theo giờ Việt Nam (`Asia/Ho_Chi_Minh`). Khi VM ở trạng thái `TERMINATED`, Google Cloud ngừng tính tiền CPU/RAM (chỉ còn tiền đĩa và snapshot).

**Cách 1 — Google Cloud Console:**

1. Chọn project **`tomari-staging`** trên thanh trên cùng.
2. Mở **IAM & Admin → IAM**, tick **Include Google-provided role grants**, tìm service agent `service-<PROJECT_NUMBER>@compute-system.iam.gserviceaccount.com` và cấp quyền **Compute Instance Admin (v1)** (`roles/compute.instanceAdmin.v1`) *(hoặc custom role chỉ gồm `compute.instances.start` và `compute.instances.stop`)*.
3. Mở **Compute Engine → VM instances**, chọn tab **Instance schedules → Create schedule**:
   - **Name:** `staging-off-hours`
   - **Region:** `asia-southeast1`
   - **Start time:** `08:00` *(hoặc `07:45` để trừ hao cửa sổ khởi động ~15 phút)*
   - **Stop time:** `00:00`
   - **Time zone:** `Indochina Time (UTC+07:00) / Asia/Ho_Chi_Minh`
   - **Frequency:** `Daily`
4. Mở schedule `staging-off-hours` vừa tạo → **Add instances to schedule** → chọn **`tomari-staging-vm`** → **Add**.

**Cách 2 — Google Cloud Shell (`gcloud`):**

```bash
# 1. Lấy Project Number và cấp quyền cho Compute Engine Service Agent
PROJECT_ID="tomari-staging"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:service-${PROJECT_NUMBER}@compute-system.iam.gserviceaccount.com" \
  --role="roles/compute.instanceAdmin.v1"

# 2. Tạo Instance Schedule (tắt 00:00, bật 08:00 giờ VN; muốn trừ hao 15 phút dùng "45 7 * * *")
gcloud compute resource-policies create instance-schedule staging-off-hours \
  --project="$PROJECT_ID" \
  --region=asia-southeast1 \
  --description="Stop staging VM 00:00-08:00 Asia/Ho_Chi_Minh" \
  --vm-stop-schedule="0 0 * * *" \
  --vm-start-schedule="0 8 * * *" \
  --timezone="Asia/Ho_Chi_Minh"

# 3. Gắn schedule vào tomari-staging-vm
gcloud compute instances add-resource-policies tomari-staging-vm \
  --project="$PROJECT_ID" \
  --zone=asia-southeast1-a \
  --resource-policies=staging-off-hours

# 4. Kiểm tra lại
gcloud compute resource-policies describe staging-off-hours \
  --project="$PROJECT_ID" \
  --region=asia-southeast1
gcloud compute instances describe tomari-staging-vm \
  --project="$PROJECT_ID" \
  --zone=asia-southeast1-a \
  --format="value(resourcePolicies)"
```

**Gỡ lịch khi không dùng nữa:**

```bash
gcloud compute instances remove-resource-policies tomari-staging-vm \
  --project=tomari-staging \
  --zone=asia-southeast1-a \
  --resource-policies=staging-off-hours

gcloud compute resource-policies delete staging-off-hours \
  --project=tomari-staging \
  --region=asia-southeast1
```

**Lưu ý vận hành khi bật lịch:**

- Trên VM staging, đảm bảo `systemctl is-enabled docker` trả `enabled` và các service trong `docker-compose.prod.yml` (`cloudflared`, `frontend`, `backend`, `ai-service`, `postgres`) đều có `restart: unless-stopped` để tự chạy lại lúc `08:00`.
- **Snapshot ổ đĩa `daily-backup` (02:00 giờ VN)** vẫn chạy bình thường khi VM tắt.
- Các cron chạy **bên trong VM** (`backup-postgres.sh`, `expire-images-staging.sh`) nếu đang đặt trong khung `00:00–08:00` giờ VN sẽ bị bỏ lỡ → dời sang trước `00:00` (vd `23:30` giờ VN = `16:30 UTC`) hoặc sau `08:00` (vd `08:30` giờ VN = `01:30 UTC`).

---

## 9. Quy trình deploy ứng dụng thật

Đây là quy trình chung. Với VM staging đã triển khai ngày 13/12, xem [cách kết nối lại và kiểm tra dịch vụ](tomari_staging_deployment.md#9-kiểm-tra-dịch-vụ-trên-vm). Stack thử nghiệm trong `~/tunnel-test` đã được gỡ.

### Khởi tạo môi trường mới

Chỉ dùng cho máy chưa cài ứng dụng. Staging hiện có dùng [quy trình cập nhật](../plans/ci_cd_plan.md#cd-staging).

1. **Bật VM** của môi trường cần deploy.
2. **Đưa code lên VM bằng deploy key chỉ đọc:**

   ```bash
   ssh-keygen -t ed25519 -C "$(hostname -s)" -f ~/.ssh/github_deploy -N ""
   cat ~/.ssh/github_deploy.pub   # dán vào GitHub repo → Settings → Deploy keys (không tick write)
   cat >> ~/.ssh/config <<'EOF'
   Host github.com
     IdentityFile ~/.ssh/github_deploy
     IdentitiesOnly yes
   EOF
   git clone git@github.com:KayPham05/AgriAI.git ~/agrivision
   ```

3. **Tải hoặc copy checkpoint model** `ai/models/checkpoints/dino_base_kd/` lên VM. Checkpoint không có trong Git. Có thể chạy trực tiếp `bash .github/scripts/download_dinov2_base_kd.sh` trên VM (khóa revision Hugging Face + kiểm SHA-256), hoặc nén zip, upload qua Cloud Shell rồi dùng `gcloud compute scp`.
4. **Tạo `~/agrivision/.env`** (quyền `600`) gồm: `POSTGRES_PASSWORD`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `CORS_ALLOWED_ORIGINS`, các biến `R2_*`, biến mail và `CLOUDFLARE_TUNNEL_TOKEN`.
5. **Tạo `docker-compose.prod.yml`** trên VM. Bỏ các cổng publish, tắt Swagger và dùng origin của đúng môi trường trong `.env`.

   ```yaml
   services:
     postgres:
       ports: !reset []
       restart: always
     ai-service:
       ports: !reset []
       restart: always
     cloudflared:
       image: cloudflare/cloudflared:latest
       command: tunnel --no-autoupdate run
       environment:
         TUNNEL_TOKEN: ${CLOUDFLARE_TUNNEL_TOKEN:?Set CLOUDFLARE_TUNNEL_TOKEN in .env}
       restart: always
       depends_on:
         frontend:
           condition: service_healthy
     frontend:
       ports: !reset []
       restart: always
     backend:
       ports: !reset []
       restart: always
       environment:
         Swagger__Enabled: "false"
         Cors__AllowedOrigins: ${CORS_ALLOWED_ORIGINS:?Set CORS_ALLOWED_ORIGINS in .env}
   ```

6. **Chuẩn bị image và database.** Chỉ dùng lệnh build này cho lần cài thủ công trên VM mới. Kiểm tra đúng commit đã duyệt trước khi build.

   ```bash
   cd ~/agrivision
   dc() { docker compose -f docker-compose.yml -f docker-compose.prod.yml "$@"; }
   dc config -q &&
     dc pull postgres cloudflared &&
     dc build frontend && dc build backend && dc build ai-service &&
     dc up -d --wait --wait-timeout 120 postgres
   ```

   Khi PostgreSQL healthy, sao lưu và kiểm tra bản dump theo [hướng dẫn database](../docker_database_guide.md). Chạy riêng `dc run --rm --no-deps backend --migrate`. Dừng nếu migration lỗi.

7. **Đồng bộ catalog sau migration.** Chạy thử trước khi ghi dữ liệu.

   ```bash
   dc run --rm --no-deps -v ./database/content:/app/content:ro backend \
     --import-catalog-content /app/content/tomato_catalog_content.json --dry-run
   ```

   Nếu có cảnh báo, lỗi hoặc mục chờ duyệt, dừng để kiểm tra. Nếu có thay đổi và mọi mục đều được duyệt, tạo và kiểm tra bản sao lưu sau migration rồi chạy lại lệnh trên bỏ `--dry-run`. Chạy thử lần cuối để xác nhận `0 changes`. Nếu dữ liệu đã khớp, bỏ qua lần ghi.

8. **Kiểm tra nội bộ.** Chạy `dc up -d --wait --wait-timeout 300 ai-service`, thử dự đoán rồi chạy `dc up -d --wait --wait-timeout 300 backend frontend`. Kiểm tra `/api/health` và `/api/health/deps` qua frontend.
9. **Chuyển tunnel.** Xác nhận không còn connector cũ trước khi chạy `dc up -d cloudflared`. Đặt route của đúng môi trường về `http://frontend:3000`. Hoàn tất [checklist nghiệm thu](../vps_deployment.md#4-checklist-nghiệm-thu).

10. **Kiểm tra:** mở trang, đăng nhập, chạy thử chẩn đoán ảnh cà chua. Xem `dc logs` của từng service.

```mermaid
flowchart TD
    S([Code sẵn sàng]) --> A[Bật VM]
    A --> B{Lần deploy đầu?}
    B -- có --> C[Tạo deploy key<br/>git clone repo]
    C --> D[Copy checkpoint dino_base_kd]
    D --> E[Tạo .env chmod 600]
    E --> F[Thêm docker-compose.prod.yml]
    B -- không --> G[Theo quy trình cập nhật và rollback ở kế hoạch CI/CD]
    F --> DB[Build image và chờ PostgreSQL healthy]
    DB --> H[Backup và kiểm tra dump]
    H --> I[Chạy migration --migrate]
    I --> J{Migration OK?}
    J -- không --> R[Dừng và kiểm tra lỗi cùng lịch sử migration]
    J -- có --> T[Dry-run catalog, backup trước khi ghi nếu cần]
    T --> V{Đã đồng bộ, không có cảnh báo?}
    V -- không --> R2[Dừng và kiểm tra báo cáo import]
    V -- có --> K[Chạy AI, backend và frontend]
    K --> W{Kiểm tra nội bộ đạt?}
    W -- không --> P
    W -- có --> L[Xác nhận connector cũ đã dừng rồi bật tunnel]
    L --> M[Đổi route Cloudflare sang<br/>http://frontend:3000]
    M --> N[Kiểm tra: mở trang, đăng nhập,<br/>chẩn đoán ảnh, xem logs]
    N --> O{Ổn?}
    O -- có --> Z([Hoàn tất])
    O -- không --> P[Xem dc logs<br/>rollback nếu cần]
```
Xem [quy trình CI/CD staging](../plans/ci_cd_plan.md#cd-staging) cho các lần cập nhật tiếp theo. VM staging 4 GB dễ thiếu RAM nếu build trực tiếp.

---

## 10. Chi phí và cảnh báo ngân sách

Các chi phí dưới đây là ước tính lúc lập kế hoạch. Đối chiếu hóa đơn thực tế trước khi điều chỉnh ngân sách.

| Hạng mục | Ước tính (khi VM chạy liên tục) |
|---|---|
| `e2-standard-2` Singapore + đĩa + snapshot | ~60–70 USD/tháng |
| `e2-medium` Singapore + đĩa | ~30–35 USD/tháng |
| VM đã tắt (chỉ tính đĩa và snapshot) | vài USD/tháng |
| Cloudflare (DNS, Tunnel, Access ≤ 50 user) | 0 USD |
| Domain `.id.vn` | Miễn phí đến 11/12/2028, sau đó tính phí gia hạn theo bảng giá Mắt Bão |

Các con số trên là ước lượng. Cần kiểm tra lại bằng Google Cloud Pricing Calculator và trang Billing.

- **Tắt VM khi không dùng**, nhất là staging.
- Budget alert: prod 2.000.000 đ, staging 1.000.000 đ.

---

## 11. Trạng thái hiện tại và việc còn lại

### Đã xong

- [x] Đăng ký domain `tomari.id.vn` (Mắt Bão)
- [x] Chuyển nameserver sang Cloudflare, domain Active
- [x] Tạo 2 GCP project, bật billing, đặt budget alert
- [x] Tạo 2 VM, firewall chỉ cho SSH qua IAP, đặt lịch snapshot
- [x] Cài Docker trên cả 2 VM
- [x] Đã thử tunnel staging với `whoami`, sau đó gỡ stack thử nghiệm và kết nối `agrivision-cloudflared-1` ngày 13/12.
- [x] Tunnel `tomari-prod`: route `tomari.id.vn` và `www.tomari.id.vn`
- [x] Tạo Cloudflare Access cho staging (policy `team-members`, OTP). Đã xác nhận 2026-12-11: hỏi email → OTP → mới ra 1033 (VM tắt)
- [x] Đã tắt cả hai VM sau đợt thử tunnel. Ngày 13/12 đã bật lại VM staging.
- [x] Hợp nhất code frontend mới nhất lên `main` (PR #122 `AGRI-201-refactor-web`, commit `2aa17884`) — đã triển khai thủ công trên staging

### Staging ngày 13–14/12/2026

- [x] Deploy key chỉ đọc, checkpoint đã kiểm SHA-256, 17 biến môi trường và 5 image đã sẵn sàng.
- [x] PostgreSQL healthy, 20 migration, 2 bản dump và 66 mục catalog đã duyệt. Dry-run sau import còn 0 thay đổi.
- [x] Chạy hai ảnh mẫu qua AI và kiểm tra kết nối từ backend tới PostgreSQL và AI.
- [x] Khởi động frontend và kiểm tra trang chủ cùng hai API sức khỏe qua proxy nội bộ.
- [x] Qua frontend nội bộ, ảnh cà chua trả HTTP 200 kèm token khách và lá lúa trả HTTP 422.
- [x] Đã chuyển tunnel sang frontend và thử chẩn đoán trên tên miền staging.
- [x] Người triển khai xác nhận đã thay token R2.
- [x] [Đã khôi phục bản mã R2 trên Windows](tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) và đối chiếu 20 migration cùng số lượng bản ghi của 10 bảng.
- [x] Đã chạy `staging.py update` trên VM. Website và API qua domain đạt theo xác nhận của người vận hành.
- [x] [Rollback hai chiều](tomari_staging_deployment.md#16-nghiệm-thu-cicd-staging) giữa bản registry và bản local, website đạt ở cả hai lượt.
- [x] Khôi phục qua IAP vào PostgreSQL cô lập, đạt 12/12 kiểm tra và đã dọn container thử.
- [x] Đối chiếu release, ID image, migration và kiểm tra website sau rollback.
- [x] Lưu bằng chứng và gỡ pause sau rollback.
- [x] Cài cấu hình xoay log và kiểm tra bằng logrotate -d.
- [x] Bật cron và xác nhận VM fetch khi SHA không đổi.
- [x] VM tự động triển khai `39236ddd` sau PR #127.
- [x] Đã đối chiếu cả ba dịch vụ trong hai tệp release. Người vận hành xác nhận website đạt.
- [x] [Kiểm tra hạn mức dự đoán của khách](tomari_staging_deployment.md#14-ip-và-giới-hạn-yêu-cầu). Backend trả 429 ở yêu cầu thứ 11. Chưa xác nhận cách tách hạn mức giữa hai IP.
- [x] [Ghi nhận kết quả kiểm tra 15.1–15.8](tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend) trên staging và kết quả test phân quyền cục bộ.
- [x] [Đối chiếu dependency bước 15.9](tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend) trên mã nguồn, lockfile và tập gói AI phân giải lại. Đã bổ sung SEC-14 đến SEC-16.
- [x] [Chốt bàn giao bước 15.10](tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend) với 16 mục cần sửa hoặc xác minh. Ưu tiên SEC-12.
- [ ] Đối chiếu [đầu ra kiểm tra VM bước 15.9](tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend) với cấu hình build và bản vá Ubuntu. Người triển khai đã xác nhận chạy lệnh.

### Production ngày 15/12/2026 (AGRI-224 và AGRI-225)

- [x] Đã hoàn thiện hạ tầng nội bộ trên `tomari-prod-vm` (SHA `71979aa5`, `dino_base_kd` SHA-256, 25/25 migration, 79 mục catalog, SEC-09A 3 role, 4 container healthy nội bộ, 0 host port, Swagger tắt, dự đoán cà chua `200` / lá lúa `422`), backup mã hóa `age` X25519 lên `agrivision-backups-prod` + restore cô lập đạt + cron `daily` 20:00 UTC, Ops Agent (0 dòng lộ 4 mẫu token) + `check-container-restarts.sh` + 7 Alert Policies `[Prod]` + Dashboard `Tomari Prod Overview`. Xem [báo cáo AGRI-224](../reports/AGRI-224/README.md).
- [x] Bật lại `tomari-prod-vm`, Policy #4 và `cloudflared`. Tunnel `tomari-prod` healthy, trỏ domain gốc tới `http://frontend:3000`.
- [x] [AGRI-225](../reports/AGRI-225/README.md) đã promote `cd4d5d33`, rollback về `71979aa5` và promote lại. Hai API health trả 200 DYNAMIC, Swagger trả 404.
- [x] Cài cron dọn ảnh lúc 20:30 UTC sau khi chạy tay đạt. Hai Uptime Check đạt 6/6 điểm đo mỗi check. Đã nhận email thử của Policy #6.

### Cần xác nhận lại

- [ ] Access: thử một email **ngoài** danh sách để chắc chắn không nhận được mã OTP
- [x] Production có 4 GiB swap theo [AGRI-224](../reports/AGRI-224/README.md).
- [x] `https://www.tomari.id.vn/` trả 301 về `https://tomari.id.vn/`.
- [x] API Cloudflare ngày 13/12 xác nhận Always Use HTTPS, Min TLS 1.2, TLS 1.3 và Bot Fight Mode đã bật. HSTS đang tắt.
- [x] API Cloudflare ngày 13/12 xác nhận cảnh báo Down cho `tomari-prod`, có 3 địa chỉ email nhận thông báo.
- [x] Giữ cảnh báo Tunnel Down của `tomari-staging` ở trạng thái tắt theo quyết định của người vận hành. VM staging thường xuyên bật, tắt theo từng đợt kiểm thử.
- [ ] `unattended-upgrades` đã cài trên cả 2 VM

### Việc còn lại trước khi lên production

- [ ] Xử lý [SEC-12 và các mục ưu tiên](tomari_staging_deployment.md#15-kiểm-tra-bảo-mật-backend). Ngừng ghi JWT, đánh giá log cũ, tách quyền PostgreSQL và chạy AI bằng user riêng. Xác minh lại trên staging sau khi triển khai bản sửa.

- [ ] Nâng backend từ .NET 9 lên phiên bản còn được hỗ trợ, ưu tiên .NET 10 LTS. Đối chiếu [vòng đời hỗ trợ](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core) và chạy lại kiểm thử trước khi triển khai.

- [ ] **Kiểm tra IP dùng cho rate limit.** [Program.cs](../../backend/src/AgriVision.API/Program.cs) và [StorageTrafficLimits.cs](../../backend/src/AgriVision.API/Middleware/StorageTrafficLimits.cs) dùng `RemoteIpAddress` cho đăng nhập hoặc dự đoán của khách. Nếu backend chỉ thấy IP của proxy, các máy khách có thể dùng chung hạn mức. Đối chiếu hai IP nguồn trên staging trước khi sửa.
- [ ] Thêm `docker-compose.prod.yml` vào repo (theo quy trình branch/Jira của dự án)
- [ ] Deploy key GitHub chỉ đọc cho mỗi VM
- [x] Đã đối chiếu SHA-256 checkpoint `dino_base_kd` trên Production trong AGRI-224.
- [x] Production đã có `.env` quyền 600, 25 migration và ba image cùng SHA.
- [x] Đã lưu cả hai origin trên OAuth client `Tomari Staging` (Authorized JavaScript origins): `https://tomari.id.vn`, `https://staging.tomari.id.vn`
- [ ] Đánh giá giới hạn đăng nhập trước production. Rule Cloudflare hiện có áp dụng cho `/api/predictions` trên cả zone, tính chung GET và POST.
- [x] Bật bypass cache `/api/*` cho cả hai domain. Đã kiểm tra header trên hai endpoint health Production.
- [x] [AGRI-224](../reports/AGRI-224/README.md) đã cài cron PostgreSQL `daily` lúc 20:00 UTC cho `agrivision-backups-prod`. Cron chỉ chạy khi VM bật.
- [x] Đã xác minh [publish và pull trên staging](../plans/ci_cd_plan.md#cd-staging) với ba image của `cde40a2b`.
- [ ] (Tùy chọn) DNSSEC, HSTS
- [ ] Nhắc gia hạn domain trước 11/12/2028

---

## 12. Xử lý sự cố thường gặp

Trên staging, nạp hàm `dc` ở [mục kiểm tra staging](#kiểm-tra-staging) trong phiên SSH hiện tại để dùng đúng cấu hình đang chạy.

```mermaid
flowchart TD
    A([Không vào được trang]) --> B{Lỗi gì?}
    B -- "Error 1033" --> C{VM đang chạy?}
    C -- không --> C1[Bật VM bằng gcloud ... start]
    C -- có --> C2["dc ps<br/>dc logs cloudflared"]
    C2 --> C3{Có 'Registered tunnel connection'?}
    C3 -- không --> C4[Kiểm tra TUNNEL_TOKEN trong .env,<br/>restart cloudflared]
    C3 -- có --> C5[Xem Status tunnel trên Cloudflare]
    B -- "502 Bad Gateway" --> D[Kiểm tra Service URL của route<br/>và container đích có chạy không]
    B -- "Staging không hỏi đăng nhập" --> E[Kiểm tra destination của Access app,<br/>thử cửa sổ ẩn danh mới]
    B -- "Không nhận OTP" --> F[Email có trong team-members?<br/>Kiểm tra thư Spam]
    B -- "Trang chậm / container bị kill" --> G["free -h, docker stats<br/>kiểm tra swap, RAM"]
```

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| **Error 1033** (Cloudflare Tunnel error) | VM tắt, hoặc container `cloudflared` không chạy | Bật VM; `dc ps`; `dc logs --tail 20 cloudflared` |
| **502 Bad Gateway** | Tunnel chạy nhưng service đích (`frontend`, `whoami`) chưa sẵn sàng hoặc sai tên/port trong route | Kiểm tra route Service URL; `dc ps` |
| Vào staging không bị hỏi đăng nhập | Destination của Access sai, hoặc còn cookie cũ | Kiểm tra application trong Zero Trust; thử cửa sổ ẩn danh mới |
| Không nhận được mã OTP | Email không nằm trong policy, hoặc mail rơi vào Spam | Đối chiếu email với policy `team-members`; kiểm tra Spam |
| Không SSH được | Thiếu rule `allow-ssh-iap`, VM đang tắt, hoặc thiếu quyền IAM | `gcloud compute firewall-rules list`; bật VM; kiểm tra IAM |
| `ZONE_RESOURCE_POOL_EXHAUSTED` khi tạo hoặc bật VM | Zone hết tài nguyên | Thử lại sau, hoặc dùng zone khác (`asia-southeast1-b`) |
| Container bị kill, VM treo | Thiếu RAM (nhất là staging 4 GB) | Kiểm tra swap; không build image trên VM; tăng loại máy |
| `!reset` báo lỗi | Docker Compose cũ hơn v2.24 | Cập nhật Docker |
