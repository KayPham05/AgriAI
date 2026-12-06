# Mã băm các mục nội dung cà chua (dry-run)

- File: `database/content/tomato_catalog_content.json`, SHA-256 `545250150df1524f8f00b9af742bf25d9e481ea8c387d700283f099406889af9`, 778 dòng.
- Nguồn: Cập nhật ngày 2026-12-06 sau khi bổ sung nội dung cho `Ca_chua___Dom_vi_khuan` (`#4`) và `Ca_chua___Khoe_manh` (`#5`) theo migration `TomatoOnlyCatalog`. 64/66 mã băm giữ nguyên từ `--dry-run` trên `agri200-live`; 2 mã `#4`, `#5` đã đối chiếu khớp trực tiếp giữa `CatalogContentFile.Parse` (`.NET`) và Python. Sau đó thêm nguồn Clemson HGIC vào mục bệnh `#5` nên mã `#5` đổi; dry-run lại trên `agri200-live`, 65 mã còn lại giữ nguyên. Python khớp lại 10/10 mã bệnh.
- Kết quả: 0 approved, 66 pending, 0 changes. Khớp 66/66 giữa `.NET` và Python.

| # | Loại | Mục | contentHash (SHA-256) |
|---|---|---|---|
| 1 | Bệnh | Ca_chua___Chay_la_som | `e7f57e5c5de7f59bae8df0713db3517f4851b0fce280886bdb061ba8150fc54b` |
| 2 | Bệnh | Ca_chua___Dom_la_Septoria | `ce458a743ef2e83fce0e074e3f9da978a8d4ea81cbf95458ff9ae586b82c1f0b` |
| 3 | Bệnh | Ca_chua___Dom_muc_tieu | `c410877b31f05fa445f1ff96bdedf3e3c124c0db30c1bf03fa4d501556fb0b4a` |
| 4 | Bệnh | Ca_chua___Dom_vi_khuan | `4b8020bdaed1638a890a5bf560c58bb3d3bb2fb3e2b0c9be99a468c21137d149` |
| 5 | Bệnh | Ca_chua___Khoe_manh | `dc87868aad35d04e55c5e4cbb1522096a4e10f63b870e78aa840f9ea2422a473` |
| 6 | Bệnh | Ca_chua___Moc_la | `cd5833a95e43e8b88306244430de5f76fe7b08e00a6f531b851b8369352ad7cc` |
| 7 | Bệnh | Ca_chua___Moc_suong | `bfda30bb5dd6ace957a96ee7bd3b7394be37dd7ff96af867bdbb920581879dd6` |
| 8 | Bệnh | Ca_chua___Nhen_do | `3ca328d7a5ebdb7ca41619f632b474dd13db39825a1cdf0581c0d9d2f3883b6a` |
| 9 | Bệnh | Ca_chua___Virus_kham_la | `3dafdd0a332d072752bc963ca1725b85bcc35bd1fe7110198d600a0f0b9454ae` |
| 10 | Bệnh | Ca_chua___Virus_xoan_vang_la | `d72613c0beb646fedf6c6cc5fc2e537f67f911c6feb4cabc0611505dda246bec` |
| 11 | Thuốc | Dithane M-45 80WP / Mancozeb 800 g/kg | `e7cdabe8e190ad39ef21e75c4f916badb9e53dd69a870ec81f517754b881fcc1` |
| 12 | Công dụng thuốc | Dithane M-45 80WP / Mancozeb 800 g/kg / Ca_chua___Moc_suong | `aab8a13cfd426789d9e40e26657057d58add0544249035b3f5ecd02c207ae5f0` |
| 13 | Thuốc | Insuran 50WG / Dimethomorph 50% w/w | `4ab43c574578e9043e5bab4271085d85b763f44b653561803f20e5768d233ed8` |
| 14 | Công dụng thuốc | Insuran 50WG / Dimethomorph 50% w/w / Ca_chua___Moc_suong | `bfe42ef99844211c7ae9bda0f1c3c0190fe2cac7dcc1db62c96adb5d97141475` |
| 15 | Thuốc | Infinito 687.5SC / Fluopicolide 62.5 g/l + Propamocarb hydrochloride 625 g/l | `7d74743e2c753d626ec9a2b346e040dc1750485b12862f593bb2da1f4764cdcf` |
| 16 | Công dụng thuốc | Infinito 687.5SC / Fluopicolide 62.5 g/l + Propamocarb hydrochloride 625 g/l / Ca_chua___Moc_suong | `6f1c8e7d2881a3f086f4a8e154ed70cc3b65ab329ad7bea0bf12891b320e4a75` |
| 17 | Thuốc | Perolis 170SC / Azoxystrobin 155 g/l + Oxathiapiprolin 15 g/l | `fa2395ab1b626a06c28aa726224a1d85c0902800fdd1de4dc2101e8196f5f396` |
| 18 | Công dụng thuốc | Perolis 170SC / Azoxystrobin 155 g/l + Oxathiapiprolin 15 g/l / Ca_chua___Moc_suong | `ed12bdc74ab7cab1f0273b5df981634ae8e5e43f8842ed72464f705ec96615b7` |
| 19 | Thuốc | Cyfarost 100SC / Cyazofamid 100 g/l | `281efb52f15cc67c4a719206363824154d9f3c638688505c291388a549a2c51f` |
| 20 | Công dụng thuốc | Cyfarost 100SC / Cyazofamid 100 g/l / Ca_chua___Moc_suong | `728d77f2366779262176fe73c9a0bd160ef7c1325965beec7d030baad0e84277` |
| 21 | Thuốc | Avatop 60WG / Azoxystrobin 20% w/w + Dimethomorph 40% w/w | `397a7d15a4838faa70a0c1e3ad444b8dbc90757704d80615a3e5dfb6e4f95f4d` |
| 22 | Công dụng thuốc | Avatop 60WG / Azoxystrobin 20% w/w + Dimethomorph 40% w/w / Ca_chua___Moc_suong | `c5c5872e8e16ee56182568cf807daa65b1472cd0f3b4f0a62ede1f2283d44a9b` |
| 23 | Thuốc | Revus Opti 440SC / Chlorothalonil 400 g/l + Mandipropamid 40 g/l | `3c0a7aa9285d084cd4f331086e48b69a85228ea418da6a44ecc60cbb8ca1aa68` |
| 24 | Công dụng thuốc | Revus Opti 440SC / Chlorothalonil 400 g/l + Mandipropamid 40 g/l / Ca_chua___Moc_suong | `07bc463b861aa242f2ba7240719d258e3fb9210b99c3ce519d5dd2d00dc09569` |
| 25 | Thuốc | BM Bordeaux M 25WP / Bordeaux mixture (Cu 25% w/w) | `29c9359695bde79939ebf418857835250e35ccd39d0058646c08671de18b3ffd` |
| 26 | Công dụng thuốc | BM Bordeaux M 25WP / Bordeaux mixture (Cu 25% w/w) / Ca_chua___Moc_suong | `e85a3c38099ca7618ef1ed79e6b572230bb4a6f1d75d5d1e2855b29a3976199c` |
| 27 | Thuốc | Profiler 711.1WG / Fluopicolide 44.4 g/kg + Fosetyl-aluminium 666.7 g/kg | `dc0bf41bb9c29477fcfc0db16728971ce0b660e2d0bae7f7d56cf87423f18c2a` |
| 28 | Công dụng thuốc | Profiler 711.1WG / Fluopicolide 44.4 g/kg + Fosetyl-aluminium 666.7 g/kg / Ca_chua___Moc_suong | `14c766c7119f079f6b66b1bcecb91cf19d8cd3e1fe7d666942ea80540ac7779f` |
| 29 | Thuốc | Amistar 250 SC / Azoxystrobin 250 g/l | `28c384d61a01951f1b5cbb76f388bae40b9c4f04c424028a6773622d8954e73a` |
| 30 | Công dụng thuốc | Amistar 250 SC / Azoxystrobin 250 g/l / Ca_chua___Chay_la_som | `dbc664f735a976a790c4912ad2c9e85f6baac5bb5d569433d7250b859cccff7c` |
| 31 | Thuốc | Ortiva 600SC / Azoxystrobin 100 g/l + Chlorothalonil 500 g/l | `269fa06c0bf7667973c1cced1316a61e7d953a1600d5bbe26fb4a90f9a4d721a` |
| 32 | Công dụng thuốc | Ortiva 600SC / Azoxystrobin 100 g/l + Chlorothalonil 500 g/l / Ca_chua___Chay_la_som | `171b7b8f7c7b6624663970e2e0ddb4f5056c7e806c9a06fdd568f8c0e1d251ad` |
| 33 | Thuốc | Cevya 400SC / Mefentrifluconazole 400 g/l | `39cf3708798da0c4b8f041915baaff1291c56e165f21fb1f9075a8fd64b06d04` |
| 34 | Công dụng thuốc | Cevya 400SC / Mefentrifluconazole 400 g/l / Ca_chua___Chay_la_som | `a553192a5a9caba85d56e703822bf066e83a361940da6b53c0f93d3f11ffcea9` |
| 35 | Thuốc | Polyram 80WG / Metiram complex 800 g/kg | `61842921e16c18085f6049ca6f212527beae8b6bf68d957c28b4a822c29260b6` |
| 36 | Công dụng thuốc | Polyram 80WG / Metiram complex 800 g/kg / Ca_chua___Chay_la_som | `7a9e3b7e547c987c244a8f0c99f52a76e9b16a0c6f5ae1e8db5bb46ce5a6064b` |
| 37 | Thuốc | Triforce 500WG / Trifloxystrobin 500 g/kg | `c855345aaca5758069b2b29a3a7bbc88c7fe0c9e2aad0d22a2ce99f90f150157` |
| 38 | Công dụng thuốc | Triforce 500WG / Trifloxystrobin 500 g/kg / Ca_chua___Chay_la_som | `5034f00f770349303c02c2c096ffcd72b4b250e8b98ba383fd6b08a80c900d7e` |
| 39 | Thuốc | Antracol 70WP / Propineb 700 g/kg | `cd5cc0fc668dab834b0f9e67798414f64136a9f3e2f37f01a4103c684db2adaf` |
| 40 | Công dụng thuốc | Antracol 70WP / Propineb 700 g/kg / Ca_chua___Chay_la_som | `cb14844b7b07b33a75b69b0fc2dd579c079777289fd242de6c75b76ddd5f880b` |
| 41 | Thuốc | Anti-xo 200WP / Bismerthiazol 200 g/kg | `9528abcfe3f0eab8a6fd0ba3c015dc512a9d8bb2cd4e0bb367784dbbe8ba05f8` |
| 42 | Công dụng thuốc | Anti-xo 200WP / Bismerthiazol 200 g/kg / Ca_chua___Dom_vi_khuan | `f0b76bd8055e660f682a431be64707ee0293720f6456486239c1bfeb33f8e0b5` |
| 43 | Thuốc | Regalia 12SL / Reynoutria sachalinensis (chiết xuất cốt khí củ) 12% | `2028e03a8eb83b520fafdbfb1c0a40b88ce9078dcf727e34e90ce3845d7e81d2` |
| 44 | Công dụng thuốc | Regalia 12SL / Reynoutria sachalinensis (chiết xuất cốt khí củ) 12% / Ca_chua___Dom_vi_khuan | `016d455984f9211db1d78f2507773aa048916cefc0d045404d37f14b753e24fd` |
| 45 | Thuốc | Anmite 40SC / Bifenazate 20% w/w + Spirodiclofen 20% w/w | `a8329e52778c236fcca8232df221f92cd605aba911b26a2a9891d2f54f095a19` |
| 46 | Công dụng thuốc | Anmite 40SC / Bifenazate 20% w/w + Spirodiclofen 20% w/w / Ca_chua___Nhen_do | `d0d0ca81f9a72cd9bbe975b09673e388ad9de8d0d474a132efa9a523646b3e1c` |
| 47 | Thuốc | Agrovertin 50EC / Abamectin 50 g/l | `26d73b2173bfa0ec9feca907be5d36d19312eb8984b3a36dc92b934ed95bd8a1` |
| 48 | Công dụng thuốc | Agrovertin 50EC / Abamectin 50 g/l / Ca_chua___Nhen_do | `35d2300aac3296f1e00b2ef60553cea9be731448a36480cf9169f41199c3f7d8` |
| 49 | Thuốc | Prev-AM 5.4ME / D-limonene (tinh dầu cam) 5.4% w/w | `3ad02081e14da5703dfa5db799ca4c7b73dc1172727ce88aef23d7bf80fd67cf` |
| 50 | Công dụng thuốc | Prev-AM 5.4ME / D-limonene (tinh dầu cam) 5.4% w/w / Ca_chua___Nhen_do | `0b8c24f0f6d4f45ebd7019134cf2ebbbc2a9ea70616d28a9468be32d8891a074` |
| 51 | Thuốc | Mallot 50DC / Afidopyropen 50 g/l | `21c2d261aed44b2740a5d66ee46c1e0f9e1b6eced049a3d8be764c7829777aaa` |
| 52 | Công dụng thuốc | Mallot 50DC / Afidopyropen 50 g/l / Ca_chua___Virus_xoan_vang_la | `f15b59bfcb9a7d3ee150738fbb194226d92782f2e51caee3943990715b508323` |
| 53 | Thuốc | Movento 150OD / Spirotetramat 150 g/l | `284dc4d8c84c24ac69bee8cbd4fac530314e6c0d8b2256050e70e2e94a6c2dfc` |
| 54 | Công dụng thuốc | Movento 150OD / Spirotetramat 150 g/l / Ca_chua___Virus_xoan_vang_la | `5759eefe8dbab940836ad3dca066ad503d86c6041d80166394b5cf410d4fb149` |
| 55 | Thuốc | Oshin 20WP / Dinotefuran 20% w/w | `4cc25fd272dbef01cfc480b77f4a18c6a4680c8c793d9e8eca814952f1546517` |
| 56 | Công dụng thuốc | Oshin 20WP / Dinotefuran 20% w/w / Ca_chua___Virus_xoan_vang_la | `f26293a4a309abf0a94fe39dd232eaf48a664e0bab8b4aaaa3c78cd77f312b14` |
| 57 | Tài liệu | Cà chua: bệnh cháy lá sớm (đốm vòng) do Alternaria solani | `050f991389f2cb48c8101eb9bf7a5d952f1ad9608b06a53028bb9290142fcbeb` |
| 58 | Tài liệu | Cà chua: bệnh đốm lá Septoria do Septoria lycopersici | `9131e54c2d594902542b9852a2b8c23f98aa9a843502a55d6be13dbb40e02c9a` |
| 59 | Tài liệu | Cà chua: bệnh đốm mục tiêu do Corynespora cassiicola | `3bc556dfc0e95b912d6bd0d96d5fce6a3b468bcd37707ae13f5daa5f68a277c5` |
| 60 | Tài liệu | Cà chua: bệnh đốm vi khuẩn do Xanthomonas | `b3e8ae0c666cc0fce5f0d7e7825c481b37bcc8e597dba1b227784803b95e6d51` |
| 61 | Tài liệu | Cà chua: chăm sóc cây khỏe mạnh và theo dõi sâu bệnh | `e8280bc8176de8ac3821bc6367bac24825125af962263cd723074de3d039887d` |
| 62 | Tài liệu | Cà chua: bệnh mốc lá do Passalora fulva | `de5620aa328dbfaf415d70b4b79334de921372b23a21291a81d02c8059e4c6c1` |
| 63 | Tài liệu | Cà chua: bệnh mốc sương (sương mai) do Phytophthora infestans | `053000a3b1ba5497e50d311b781fb13aa686b03b55738f24c55589b416cbac48` |
| 64 | Tài liệu | Cà chua: nhện đỏ (Tetranychus) hại lá | `24608f8271e74fe0fe24f1035937b84fb524e230f333505d4ea02bca7827450f` |
| 65 | Tài liệu | Cà chua: virus khảm lá (ToMV) | `eaa65274cfa8938808b742ce0194527b6ebf70911ec52fdc4e5e9aea06d8e793` |
| 66 | Tài liệu | Cà chua: bệnh xoăn vàng lá do virus TYLCV và bọ phấn trắng | `ce03e5d5585a315893d5a3e568f5dde6f557a75f316125a122c2cd4b7c331674` |
