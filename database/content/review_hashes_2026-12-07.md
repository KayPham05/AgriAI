# Mã băm các mục nội dung cà chua (dry-run)

- File: `database/content/tomato_catalog_content.json`, SHA-256 `75a4d42439148c68a42ef22fa7fc2ca803748cf99a78a528676bdb68c0c10efb`, 1128 dòng.
- Nguồn: `--dry-run` trên stack cô lập `agri200-live` ngày 2026-12-07. Người duyệt ký 66 mục; sau Codex review lần 1, cảnh báo của 7 thuốc được sửa và ký lại. Codex review lần 2–7 sửa tiếp: `Agrovertin 50EC` bỏ "nhóm độc trung bình (GHS 3)", thêm đường phơi nhiễm, "có thể gây hại cho thiên địch"; `Agrovertin 50EC`, `Revus Opti 440SC`, `Ortiva 600SC` thay "khẩu trang" bằng thiết bị bảo vệ hô hấp đúng loại ghi trên nhãn; `Ca_chua___Virus_kham_la` và tài liệu ToMV ghi rõ cách khử trùng dụng cụ (rửa sạch, nước tẩy chứa khoảng 5% sodium hypochlorite pha 1:9 ngâm ít nhất 1 phút, Virkon S theo nhãn, bỏ TSP) và ngâm trong dung dịch sữa ít nhất 1 phút; `Ca_chua___Chay_la_som` và tài liệu cháy lá sớm sửa quan hệ phân loại Alternaria; tài liệu chăm sóc cây khỏe mạnh thêm giới hạn "chỉ áp dụng cho lá trong ảnh"; `Regalia 12SL` bỏ cụm "chiết xuất cốt khí củ" khỏi hoạt chất (tên này thuộc loài *Reynoutria japonica*), chỉ giữ tên khoa học. Người duyệt đã ký lại toàn bộ mục đã sửa.
- Kết quả: 66 approved, 0 pending, không có `Warnings`. Đã import vào stack cô lập `agri200-live` và DB chính `agriai-postgres-1` ngày 2026-12-07; dry-run lại trên cả hai báo 0 changes.

| # | Loại | Mục | contentHash (SHA-256) |
|---|---|---|---|
| 1 | Bệnh | Ca_chua___Chay_la_som | `b51fdf006d44da86a89cc90d7697618600a31871beff3d4612ca084de09317f7` |
| 2 | Bệnh | Ca_chua___Dom_la_Septoria | `ce458a743ef2e83fce0e074e3f9da978a8d4ea81cbf95458ff9ae586b82c1f0b` |
| 3 | Bệnh | Ca_chua___Dom_muc_tieu | `c410877b31f05fa445f1ff96bdedf3e3c124c0db30c1bf03fa4d501556fb0b4a` |
| 4 | Bệnh | Ca_chua___Dom_vi_khuan | `4b8020bdaed1638a890a5bf560c58bb3d3bb2fb3e2b0c9be99a468c21137d149` |
| 5 | Bệnh | Ca_chua___Khoe_manh | `dc87868aad35d04e55c5e4cbb1522096a4e10f63b870e78aa840f9ea2422a473` |
| 6 | Bệnh | Ca_chua___Moc_la | `cd5833a95e43e8b88306244430de5f76fe7b08e00a6f531b851b8369352ad7cc` |
| 7 | Bệnh | Ca_chua___Moc_suong | `bfda30bb5dd6ace957a96ee7bd3b7394be37dd7ff96af867bdbb920581879dd6` |
| 8 | Bệnh | Ca_chua___Nhen_do | `3ca328d7a5ebdb7ca41619f632b474dd13db39825a1cdf0581c0d9d2f3883b6a` |
| 9 | Bệnh | Ca_chua___Virus_kham_la | `f352e942878d5968e158a09a30ee3205a06949c2351f9de7b3a834ed3878832b` |
| 10 | Bệnh | Ca_chua___Virus_xoan_vang_la | `d72613c0beb646fedf6c6cc5fc2e537f67f911c6feb4cabc0611505dda246bec` |
| 11 | Thuốc | Dithane M-45 80WP / Mancozeb 800 g/kg | `e7cdabe8e190ad39ef21e75c4f916badb9e53dd69a870ec81f517754b881fcc1` |
| 12 | Công dụng thuốc | Dithane M-45 80WP / Mancozeb 800 g/kg / Ca_chua___Moc_suong | `aab8a13cfd426789d9e40e26657057d58add0544249035b3f5ecd02c207ae5f0` |
| 13 | Thuốc | Insuran 50WG / Dimethomorph 50% w/w | `e7d04190aca9376908f126eb4fd0c28285e208971bdce682eb5bd031dd85b820` |
| 14 | Công dụng thuốc | Insuran 50WG / Dimethomorph 50% w/w / Ca_chua___Moc_suong | `bfe42ef99844211c7ae9bda0f1c3c0190fe2cac7dcc1db62c96adb5d97141475` |
| 15 | Thuốc | Infinito 687.5SC / Fluopicolide 62.5 g/l + Propamocarb hydrochloride 625 g/l | `7d74743e2c753d626ec9a2b346e040dc1750485b12862f593bb2da1f4764cdcf` |
| 16 | Công dụng thuốc | Infinito 687.5SC / Fluopicolide 62.5 g/l + Propamocarb hydrochloride 625 g/l / Ca_chua___Moc_suong | `6f1c8e7d2881a3f086f4a8e154ed70cc3b65ab329ad7bea0bf12891b320e4a75` |
| 17 | Thuốc | Perolis 170SC / Azoxystrobin 155 g/l + Oxathiapiprolin 15 g/l | `78de796d1114b19b67c010708f5ed989b5d2de12b0754bff3fb17aa9ed4272be` |
| 18 | Công dụng thuốc | Perolis 170SC / Azoxystrobin 155 g/l + Oxathiapiprolin 15 g/l / Ca_chua___Moc_suong | `ed12bdc74ab7cab1f0273b5df981634ae8e5e43f8842ed72464f705ec96615b7` |
| 19 | Thuốc | Danjiri 10SC / Ethaboxam 100 g/l | `8f12a5af14d2144c93b761509b411900a802ae7112bbb00bdb9501942af128c6` |
| 20 | Công dụng thuốc | Danjiri 10SC / Ethaboxam 100 g/l / Ca_chua___Moc_suong | `7b0fa18d75f59bde94b1f7b666cf392dbb7d48965cf222d34e7c5d0edb36a2e3` |
| 21 | Thuốc | Newtracon 70WP / Propineb 700 g/kg | `dd463c66dc1db6847faf764792e7fd41ad866eebc5f143862a001d749bdf176a` |
| 22 | Công dụng thuốc | Newtracon 70WP / Propineb 700 g/kg / Ca_chua___Moc_suong | `47355aa54206389f0cc8f89b779f16d823e22f7c7c776e910f048d14fc0a368b` |
| 23 | Thuốc | Revus Opti 440SC / Chlorothalonil 400 g/l + Mandipropamid 40 g/l | `2e4e044a4cd4365a8b6656bfe1af029030cf4767ac81eb9adf9aed2a01134bb2` |
| 24 | Công dụng thuốc | Revus Opti 440SC / Chlorothalonil 400 g/l + Mandipropamid 40 g/l / Ca_chua___Moc_suong | `07bc463b861aa242f2ba7240719d258e3fb9210b99c3ce519d5dd2d00dc09569` |
| 25 | Thuốc | BM Bordeaux M 25WP / Bordeaux mixture (Cu 25% w/w) | `29c9359695bde79939ebf418857835250e35ccd39d0058646c08671de18b3ffd` |
| 26 | Công dụng thuốc | BM Bordeaux M 25WP / Bordeaux mixture (Cu 25% w/w) / Ca_chua___Moc_suong | `e85a3c38099ca7618ef1ed79e6b572230bb4a6f1d75d5d1e2855b29a3976199c` |
| 27 | Thuốc | Profiler 711.1WG / Fluopicolide 44.4 g/kg + Fosetyl-aluminium 666.7 g/kg | `dc0bf41bb9c29477fcfc0db16728971ce0b660e2d0bae7f7d56cf87423f18c2a` |
| 28 | Công dụng thuốc | Profiler 711.1WG / Fluopicolide 44.4 g/kg + Fosetyl-aluminium 666.7 g/kg / Ca_chua___Moc_suong | `14c766c7119f079f6b66b1bcecb91cf19d8cd3e1fe7d666942ea80540ac7779f` |
| 29 | Thuốc | Amistar 250 SC / Azoxystrobin 250 g/l | `b8b27a99e570cf0fba67233df8809cfc233af32b30ed825b65904aa228598263` |
| 30 | Công dụng thuốc | Amistar 250 SC / Azoxystrobin 250 g/l / Ca_chua___Chay_la_som | `dbc664f735a976a790c4912ad2c9e85f6baac5bb5d569433d7250b859cccff7c` |
| 31 | Thuốc | Ortiva 600SC / Azoxystrobin 100 g/l + Chlorothalonil 500 g/l | `fc2d4c5b685a35b1c7bc2547575207b46183749abce92709d64d103ced0e9fb7` |
| 32 | Công dụng thuốc | Ortiva 600SC / Azoxystrobin 100 g/l + Chlorothalonil 500 g/l / Ca_chua___Chay_la_som | `171b7b8f7c7b6624663970e2e0ddb4f5056c7e806c9a06fdd568f8c0e1d251ad` |
| 33 | Thuốc | Cevya 400SC / Mefentrifluconazole 400 g/l | `39cf3708798da0c4b8f041915baaff1291c56e165f21fb1f9075a8fd64b06d04` |
| 34 | Công dụng thuốc | Cevya 400SC / Mefentrifluconazole 400 g/l / Ca_chua___Chay_la_som | `a553192a5a9caba85d56e703822bf066e83a361940da6b53c0f93d3f11ffcea9` |
| 35 | Thuốc | Polyram 80WG / Metiram complex 800 g/kg | `61842921e16c18085f6049ca6f212527beae8b6bf68d957c28b4a822c29260b6` |
| 36 | Công dụng thuốc | Polyram 80WG / Metiram complex 800 g/kg / Ca_chua___Chay_la_som | `7a9e3b7e547c987c244a8f0c99f52a76e9b16a0c6f5ae1e8db5bb46ce5a6064b` |
| 37 | Thuốc | Triforce 500WG / Trifloxystrobin 500 g/kg | `c855345aaca5758069b2b29a3a7bbc88c7fe0c9e2aad0d22a2ce99f90f150157` |
| 38 | Công dụng thuốc | Triforce 500WG / Trifloxystrobin 500 g/kg / Ca_chua___Chay_la_som | `5034f00f770349303c02c2c096ffcd72b4b250e8b98ba383fd6b08a80c900d7e` |
| 39 | Thuốc | Antracol 70WP / Propineb 700 g/kg | `cd5cc0fc668dab834b0f9e67798414f64136a9f3e2f37f01a4103c684db2adaf` |
| 40 | Công dụng thuốc | Antracol 70WP / Propineb 700 g/kg / Ca_chua___Chay_la_som | `cb14844b7b07b33a75b69b0fc2dd579c079777289fd242de6c75b76ddd5f880b` |
| 41 | Thuốc | Anti-xo 200WP / Bismerthiazol 200 g/kg | `ce42136542dacb29b4d5bb2ba533dd0b3da13ae5a65c6717677cc53669f57299` |
| 42 | Công dụng thuốc | Anti-xo 200WP / Bismerthiazol 200 g/kg / Ca_chua___Dom_vi_khuan | `f0b76bd8055e660f682a431be64707ee0293720f6456486239c1bfeb33f8e0b5` |
| 43 | Thuốc | Regalia 12SL / Reynoutria sachalinensis 12% | `ca0f3c3a1e1083ef19f37db9c7042ed8602e55f450d3eb2687bf051ba7e4ca10` |
| 44 | Công dụng thuốc | Regalia 12SL / Reynoutria sachalinensis 12% / Ca_chua___Dom_vi_khuan | `7b1570c1330c2168d9f1395c2d0f9aa652ed177adda888446f3a429ec708df1e` |
| 45 | Thuốc | Anmite 40SC / Bifenazate 20% w/w + Spirodiclofen 20% w/w | `a8329e52778c236fcca8232df221f92cd605aba911b26a2a9891d2f54f095a19` |
| 46 | Công dụng thuốc | Anmite 40SC / Bifenazate 20% w/w + Spirodiclofen 20% w/w / Ca_chua___Nhen_do | `d0d0ca81f9a72cd9bbe975b09673e388ad9de8d0d474a132efa9a523646b3e1c` |
| 47 | Thuốc | Agrovertin 50EC / Abamectin 50 g/l | `1bb9c754166311ae069d531be25f257f0865650dd5d3ff46353c900b300aecc6` |
| 48 | Công dụng thuốc | Agrovertin 50EC / Abamectin 50 g/l / Ca_chua___Nhen_do | `35d2300aac3296f1e00b2ef60553cea9be731448a36480cf9169f41199c3f7d8` |
| 49 | Thuốc | Prev-AM 5.4ME / D-limonene (tinh dầu cam) 5.4% w/w | `3ad02081e14da5703dfa5db799ca4c7b73dc1172727ce88aef23d7bf80fd67cf` |
| 50 | Công dụng thuốc | Prev-AM 5.4ME / D-limonene (tinh dầu cam) 5.4% w/w / Ca_chua___Nhen_do | `0b8c24f0f6d4f45ebd7019134cf2ebbbc2a9ea70616d28a9468be32d8891a074` |
| 51 | Thuốc | Mallot 50DC / Afidopyropen 50 g/l | `21c2d261aed44b2740a5d66ee46c1e0f9e1b6eced049a3d8be764c7829777aaa` |
| 52 | Công dụng thuốc | Mallot 50DC / Afidopyropen 50 g/l / Ca_chua___Virus_xoan_vang_la | `f15b59bfcb9a7d3ee150738fbb194226d92782f2e51caee3943990715b508323` |
| 53 | Thuốc | Movento 150OD / Spirotetramat 150 g/l | `284dc4d8c84c24ac69bee8cbd4fac530314e6c0d8b2256050e70e2e94a6c2dfc` |
| 54 | Công dụng thuốc | Movento 150OD / Spirotetramat 150 g/l / Ca_chua___Virus_xoan_vang_la | `5759eefe8dbab940836ad3dca066ad503d86c6041d80166394b5cf410d4fb149` |
| 55 | Thuốc | Oshin 20WP / Dinotefuran 20% w/w | `4cc25fd272dbef01cfc480b77f4a18c6a4680c8c793d9e8eca814952f1546517` |
| 56 | Công dụng thuốc | Oshin 20WP / Dinotefuran 20% w/w / Ca_chua___Virus_xoan_vang_la | `f26293a4a309abf0a94fe39dd232eaf48a664e0bab8b4aaaa3c78cd77f312b14` |
| 57 | Tài liệu | Cà chua: bệnh cháy lá sớm (đốm vòng) do Alternaria solani | `29dac1354a6746dda38632071fb76c3802bc3020977b1c314cbbcb89bec8d7bb` |
| 58 | Tài liệu | Cà chua: bệnh đốm lá Septoria do Septoria lycopersici | `9131e54c2d594902542b9852a2b8c23f98aa9a843502a55d6be13dbb40e02c9a` |
| 59 | Tài liệu | Cà chua: bệnh đốm mục tiêu do Corynespora cassiicola | `3bc556dfc0e95b912d6bd0d96d5fce6a3b468bcd37707ae13f5daa5f68a277c5` |
| 60 | Tài liệu | Cà chua: bệnh đốm vi khuẩn do Xanthomonas | `b3e8ae0c666cc0fce5f0d7e7825c481b37bcc8e597dba1b227784803b95e6d51` |
| 61 | Tài liệu | Cà chua: chăm sóc cây khỏe mạnh và theo dõi sâu bệnh | `45f265d00a177a13a5216975c1e608be1b48ef2924b5a63d66bc5c91f66d397b` |
| 62 | Tài liệu | Cà chua: bệnh mốc lá do Passalora fulva | `de5620aa328dbfaf415d70b4b79334de921372b23a21291a81d02c8059e4c6c1` |
| 63 | Tài liệu | Cà chua: bệnh mốc sương (sương mai) do Phytophthora infestans | `053000a3b1ba5497e50d311b781fb13aa686b03b55738f24c55589b416cbac48` |
| 64 | Tài liệu | Cà chua: nhện đỏ (Tetranychus) hại lá | `24608f8271e74fe0fe24f1035937b84fb524e230f333505d4ea02bca7827450f` |
| 65 | Tài liệu | Cà chua: virus khảm lá (ToMV) | `d486584fe7cc5bf8077c852fdaafc19132c9bea7c73189a105fd3797f3fcc5ae` |
| 66 | Tài liệu | Cà chua: bệnh xoăn vàng lá do virus TYLCV và bọ phấn trắng | `ce03e5d5585a315893d5a3e568f5dde6f557a75f316125a122c2cd4b7c331674` |
