# Mầm v0.10 — Rive rig (v0.9 làm lại kiểu anime: v0.3 + `sleep`, `speaking`, các trạng thái sống động MB-818, chuyến bay đến MB-894, các biến thể MB-896 và hai điệu nhảy `moonwalk`, `kpop_cheer`)

> Nguồn sinh asset, đã đưa vào repo trong MB-767 (bản gốc ở
> `creative/mam-rive/`, nằm ngoài Git). Thư mục này không được Next.js phục vụ.
> Build hiện tại ghi `public/mam/mam-v10.riv` (v0.10; `mam-v09.riv`, `mam-v08.riv`, `mam-v07.riv` và `mam-v06.riv` còn đó để rollback). Hash của file đó được khóa trong
> `features/mam/mam-contract.ts`, `docs/ADR_MAM_RIVE_V2_CONTRACT.md`. Nếu đổi `build.mjs`, phải build lại, cập
> nhật hash và làm lại QA hình ảnh. Các lệnh bên dưới chạy trong thư mục gốc
> `creative/mam-rive/`.

Rig Rive dựng lại từ canvas **"Mầm — Character Sheet v0.3"** (file
`source/mam_v03_rive_layers.svg`). Bản này thay phần art 2.5D gradient của
`../mam-companion` (v0.4). Hợp đồng điều khiển giữ nguyên, nên consumer chỉ cần
đổi file `.riv`.

## Xem nhanh

- `states-sheet.png`: 10 trạng thái, render native bằng Rive CLI.
- `hero-strip.png`: các frame của Hero celebrate (frame 4 đến 72).
- `controls-sheet.png`: hero frame 4, rồi hero, soft và light_success sau khi
  tự về idle, light_success đang chạy, reducedMotion, chỉ đặt enum hero mà
  không fire, và isVisible=false (ô trống).
- `rig/build/mam-v10.riv`: bản build unsigned để preview cục bộ (xem kích thước ở mục v0.10).

Preview trực tiếp (PowerShell, trong thư mục này):

```powershell
.\Preview.ps1
.\Preview.ps1 -State curious -AttentionDirection 0.6
.\Preview.ps1 -State celebrate_hero
.\Preview.ps1 -ReducedMotion
```

## Cấu trúc

- Artboard `companion_main`, 512×512, nền trong suốt. Art map từ toạ độ
  canvas: `X = 256 + (x−120)·1.5`, `Y = 256 + (y−101)·1.5`.
- 74 node có tên, pivot đặt đúng khớp xoay: `mam` (chân), `sprout` (gốc cuống),
  `leafL/leafR` (gốc lá), `armL/armR` (vai), `head` (cổ), `body` (đáy thân).
- Biến thể mắt (`open, wide, focus, lookup, soft, sad, happy`), mày
  (`neutral, raised, high, soft, sad, low`), miệng (`smile, gentle, rest, side,
  frown, o, talk, open, big`) và mí (`lidSoft, lidSad, lidBlink`) xếp chồng đúng vị trí.
  Mỗi state chỉ bật biến thể của nó.
- FX: `fxCurious, fxListen, fxThink, thinkRings, fxExplain, fxHappy,
  fxSparkle, fxRing, fxConfetti`, cùng `tear` và `orbDim` (giọt sáng tắt khi buồn).

## Hợp đồng điều khiển (không đổi so với v0.2/v0.4)

State machine `MamBehaviorController`, View Model `MamControls`, instance `Default`.

| Property | Kiểu | Ý nghĩa |
| --- | --- | --- |
| `behaviorState` | enum `idle, curious, listening, thinking, gentle, explaining, light_success, celebrate_soft, celebrate_hero, rest, sad, happy, sleep, speaking, drowsy, wake, giggle, tickled, dangle, nod, stretch, look_around, scratch, point, pilot, pilot_wave, hop_down, wave, spin, dance, clap, thumbs_up, fist_pump, sit_hug, hang, pop_up, moonwalk, kpop_cheer` (38 giá trị, ID cố định theo thứ tự này) | Hành vi |
| `attentionDirection` | number −1…1 | Hướng nhìn; đồng tử lệch tối đa 6 px |
| `celebrationTier` | enum `none, soft, hero` | Chọn celebration theo tier |
| `playOnce` | trigger | Phát one-shot đã chọn |
| `returnToDock` | trigger | Ngắt và về idle |
| `reducedMotion` | boolean | Giữ pose tĩnh, chặn celebration |
| `isVisible` | boolean | Ẩn nhân vật và bóng |

Bốn layer:

- **Behavior** blend tư thế: 260 ms, riêng `sad` 600 ms theo motion spec.
- **Face** đổi mắt, mày, miệng tức thì (0 ms), để không bị bóng mặt chồng
  khi chuyển state.
- **Attention** điều khiển hướng nhìn.
- **Blink** (v0.6) chớp mắt 0,2 s khi `behaviorState=idle`, rồi chờ ngẫu nhiên 3, 4, 5 hoặc 6 s
  (`random` của state machine). Layer này chỉ key `scaleY` của hai mắt trong lúc chớp.

One-shot (`light_success` 1.2 s, `celebrate_soft` 2.2 s, `celebrate_hero` 1.9 s (v0.9))
cần chọn behavior hoặc tier rồi fire `playOnce`. Khi xong, asset ghi lại
`behaviorState=idle` và `celebrationTier=none`.

v0.6 (MB-818) nối thêm 10 trạng thái, đúng thứ tự `drowsy, wake, giggle, tickled, dangle,
nod, stretch, look_around, scratch, point`. Chỉ `dangle` là vòng lặp (host đặt suốt lúc kéo);
9 trạng thái còn lại là one-shot, cũng chọn behavior rồi fire `playOnce`, và asset ghi lại
`idle` khi xong. Một one-shot không có đường sang one-shot khác, nên host phải `returnToDock`
trước khi phát cái kế tiếp. `point` chỉ dựng sẵn cho MB-819.

| State | Độ dài | Tư thế (trong bảng nhân vật v0.3) |
| --- | --- | --- |
| `drowsy` | 2,5 s | Ngáp đứng, tay giơ, mí sụp, kết thúc ở mặt `sleep` |
| `wake` | 1,2 s | Bỏ chăn, dụi hai mắt, vươn vai, mở mắt |
| `giggle` | 0,8 s | Lắc nhẹ, mắt cười, miệng mở |
| `tickled` | 1,6 s | Lắc mạnh, vẫy tay, cười lớn |
| `dangle` | 0,8 s (lặp) | Bị nhấc lên, hai tay dang chếch lên, chân đá, mắt tròn |
| `nod` | 0,7 s | Hai lần gật nhẹ, mắt cười; không lấp lánh, không giơ tay |
| `stretch` | 1,8 s | Dang tay, nheo mắt, rũ nhẹ |
| `look_around` | 2,2 s | Mắt và đầu quét trái, rồi phải, rồi về giữa |
| `scratch` | 1,6 s | Tay phải gãi đầu, mày thắc mắc |
| `point` | 1,6 s | Tay phải chỉ ngang, gõ nhẹ (chưa dùng ở MB-818) |

v0.7 (MB-894) nối thêm 4 trạng thái cho cảnh Mầm lái máy bay đến dock, đúng thứ tự `pilot, pilot_wave,
hop_down, wave`, và node `goggles` (kính phi công trên trán, trên lông mày, chỉ hiện khi lái). `pilot` và
`pilot_wave` là vòng lặp do host đặt (như `dangle`); `hop_down` và `wave` là one-shot. Máy bay và vệt mây
là SVG của host (`features/mam/MamAirplane.tsx`), không nằm trong `.riv`.

| State | Độ dài | Tư thế |
| --- | --- | --- |
| `pilot` | 1,2 s (lặp) | Ngồi trong buồng lái, tay đặt trên thành, kính, lá và mầm bị gió thổi về phía đuôi |
| `pilot_wave` | 0,8 s (lặp) | Như `pilot`, tay phải vẫy |
| `hop_down` | 0,9 s | Ngồi thấp, nhảy ra, tiếp đất có squash, kính mờ dần, về tư thế dock |
| `wave` | 1,4 s | Đứng, tay phải giơ cạnh đầu, vẫy 4 nhịp |

v0.8 (MB-896) nối thêm 8 trạng thái cho các biến thể của orchestrator, đúng thứ tự `spin, dance, clap, thumbs_up,
fist_pump, sit_hug, hang, pop_up` (ID 28 đến 35), cùng các node `fistL`, `fistR`, `thumbR` (nắm tay và ngón cái, ẩn ngoài các state dùng chúng).
`sit_hug` và `hang` là vòng lặp do host đặt; sáu state còn lại là one-shot. Dù, chậu cây, biển cổ vũ, ô và bướm là SVG của host.

| State | Độ dài | Tư thế |
| --- | --- | --- |
| `spin` | 1,1 s | Nhún, nhảy, xoay hai vòng quanh trục dọc (scaleX = cos), tiếp đất có squash |
| `dance` | 2,4 s | Nhún nhảy theo nhịp (squash/stretch), lắc ±6°, lá bật, hai tay lên xuống xen kẽ biên độ lớn, chân bước |
| `clap` | 1,6 s | Giơ tay, vỗ sáu nhịp dưới cằm |
| `thumbs_up` | 1,3 s | Nháy mắt, tay phải đưa ra giơ ngón cái, hai lần nhấn |
| `fist_pump` | 1,2 s | Nhún quyết tâm, hai lần nhảy với nắm tay phải đấm lên |
| `sit_hug` | 4 s (lặp) | Ngồi, thân thấp, hai tay ôm bụng, mắt cười nhắm, đung đưa chậm |
| `hang` | 1,2 s (lặp) | Hai nắm tay giơ chữ V bám dây dù (khoảng (30,140) và (210,140)), chân đá, lá bị gió nâng, ẩn bóng |
| `pop_up` | 1,1 s | Bắt đầu ngồi thấp (chậu của host che thân), nhún sâu, bật lên giơ hai tay |

v0.9 nối thêm 2 trạng thái điệu nhảy, đúng thứ tự `moonwalk, kpop_cheer` (ID 36 và 37), cả hai là one-shot, và làm lại năm trạng thái
cũ (cùng ID) để mỗi cái có chuyển động riêng, nhiều keyframe hơn: chủ sở hữu quay màn hình staging và thấy happy, cheer, celebrate, dance
"chỉ là một nụ cười và một cú nhảy". Chỉ dùng từ vựng nhảy chung (moonwalk, chỉ tay, lắc lư, tim bằng ngón tay), không nhạc, không bài cụ thể.
Node mới `fxHeart` (ba trái tim phía trên mầm, ẩn ngoài `kpop_cheer`). Node `shadow` có key `x` riêng (bóng theo bước trượt); layer Blink
giữ key rỗng ở `shadow.rotation` thay vì `shadow.x`.

| State | Độ dài | Tư thế |
| --- | --- | --- |
| `moonwalk` | 6,2 s (372 frame) | Mặt ngầu (mắt `focus`, miệng `side`), tám bước 0,5 s: một chân phẳng trượt lùi, chân kia kiễng mũi; thân lướt ngang artboard (+40 đến -60 đơn vị canvas), tay co vung ngược chân, đầu gật theo nhịp; rồi xoay nhanh về giữa và đứng kiễng: nháy mắt, cười lớn, một tay giơ, lấp lánh |
| `kpop_cheer` | 4,5 s (270 frame) | Bốn nhịp 120 bpm: chỉ tay phải với hông nhún, chỉ tay trái, hai tay vẫy qua đầu cùng lắc thân và lá rung, hai tay vòng lên gặp nhau trên đầu (nắm tay chạm nhau, tim hiện lên), nháy mắt miệng `o` rồi cười lớn |

Năm trạng thái làm lại:

| State | Trước | Nay |
| --- | --- | --- |
| `happy` | 48 frame, không lặp | 96 frame (1,6 s), vòng lặp thật: lắc ngang, lá rung xen kẽ, nhún gót, hai mắt nheo xen kẽ; không nhảy |
| `celebrate_soft` | 0,9 s | 2,2 s (132 frame): tay giơ chậm, một vòng xoay nhẹ, confetti rơi nhẹ |
| `celebrate_hero` | 1,5 s | 1,9 s (114 frame): ngồi lấy đà, bật co chân (tuck), confetti nổ, tiếp đất squash nặng, hai nắm đấm kép |
| `dance` | 2,4 s | 3,5 s (210 frame, 120 bpm): bước ngang chân bắt chéo, hai tay đổi lên xuống, đầu nghiêng ngược thân, nhịp cuối là tư thế kết giữa sân |
| `clap` | 1,6 s | 2 s (120 frame): năm cú vỗ tay ở ngực, nhún và nghiêng đầu mỗi nhịp, miệng đổi `open` và `o`, rồi vung tay |

`spin`, `thumbs_up` và `fist_pump` giữ nguyên. Asset v0.9 nặng 287,259 byte, ngân sách mới 300 KB: xem `docs/ADR_MAM_RIVE_V2_CONTRACT.md`, mục "v0.9 amendment".

Asset v0.8 lớn hơn V1 (233,322 byte, ngân sách khi đó là 240 KB): xem `docs/ADR_MAM_RIVE_V2_CONTRACT.md`.

### v0.10: làm lại kiểu anime

Hợp đồng không đổi (38 giá trị enum, cùng ID, cùng view model). Chủ sở hữu duyệt bản thử anime; v0.10 đưa phương pháp đó vào toàn bộ các look dùng nhiều.

Rig thêm: `facePlate` (cả mặt trượt và hẹp lại để giả góc 3/4), `belly`; mắt `side, dot, sparkle, squeeze`; miệng `smirk, shout, wavy`; má tách `cheekL/cheekR` và lớp `blush` (vạch "///");
mí nửa nhắm từng bên `lidHalfL/lidHalfR` (spec `halfL`, `halfR` trong `face()`); bàn chân hai đoạn (`toe_left/toe_right` xoay ở khớp ngón, gót nhấc mà mũi vẫn phẳng);
lá hai đoạn (`leafL_tip/leafR_tip` uốn ở giữa lá, tự trễ 5 frame theo chuyển động của lá); bản sao tay sau đầu `armLb/armRb` (+ `fistLb/fistRb`): `armSet()` đổi sang bản này khi tay giơ quá 125°,
nên tay giơ cao mọc ra từ sau đầu thay vì trông như tai; FX `smear, fxSpeedH, fxSpeedV, dustL/dustR, fxImpact, fxEmph, fxSwoosh, fxSweat`.

Công cụ: `tr()` pose-to-pose (đường cong `io, in, out, back`, `hold` để cắt), lấy mẫu 2 frame cho đoạn nhanh và 3 frame cho đoạn chậm, `simplify()` bỏ key mà đường thẳng giữa hai key kề đã cho sẵn,
và quy tắc kích thước: one-shot bỏ qua kênh nó giữ ở giá trị nghỉ khi mọi loop và rest/hidden/return_to_dock cũng giữ kênh đó ở giá trị nghỉ. Build tự kiểm tra lẫn mặt: mỗi frame của mỗi animation
có đúng một biến thể mắt mỗi bên (hoặc không có khi mí nhắm), một mày mỗi bên và một miệng.

| State | v0.9 | v0.10 |
| --- | --- | --- |
| `moonwalk` | 6,2 s | 6,8 s (408 frame) |
| `kpop_cheer` | 4,5 s | 3,8 s (228 frame) |
| `nod` | 0,7 s | 0,9 s (54) |
| `thumbs_up` | 1,3 s | 1,5 s (90) |
| `clap` | 2 s | 2,2 s (132) |
| `celebrate_soft` | 2,2 s | 2,5 s (150) |
| `celebrate_hero` | 1,9 s | 1,967 s (118) |
| `point` | 1,6 s | 1,5 s (90) |
| `wave` | 1,4 s | 1,6 s (96) |
| `giggle` | 0,8 s | 1 s (60) |
| `tickled` | 1,6 s | 1,8 s (108) |
| `pop_up` | 1,1 s | 1,2 s (72) |
| `hop_down` | 0,9 s | 1,1 s (66) |
| `wake` | 1,2 s | 1,6 s (96) |
| `drowsy` | 2,5 s | 3 s (180) |
| `stretch` | 1,8 s | 1,9 s (114) |
| `look_around` | 2,2 s | 2,5 s (150) |
| `scratch` | 1,6 s | 1,8 s (108) |
| `fist_pump` | 1,2 s | 1,4 s (84) |
| `light_success` | 1,2 s | 1,2 s (72) |
| `spin` | 1,1 s | 1,3 s (78) |
| `dance` | 3,5 s | 4 s (240) |
| `listening` (loop) | 1,2 s | 4 s |
| `gentle`, `sit_hug` (loop) | 4 s | 4 s |
| `happy` (loop) | 1,6 s | 2 s |
| `explaining` (loop) | 3 s | 3 s |

Loop giữ yên để đặt cạnh chữ (thở, lắc nhẹ, cử chỉ nhỏ, không nhảy). `gentle` và `sit_hug` là look an ủi: không mồ hôi, không FX va chạm. Asset v0.10 nặng 473,756 byte (ngân sách v0.10: 500 KB).
Dải frame và kiểm tra mép: `.artifacts/mam-v10-frames/` (ngoài repo).

Nhịp chuyển động theo bảng Motion spec của canvas:

- Idle: thở 3.5 s, lá đung đưa ±4°. Chớp mắt do layer Blink lo (3 đến 6 s, ngẫu nhiên).
- Sleep (v0.4, lặp): mắt nhắm (`lidBlink`), mày `soft`, miệng `o` phồng nhẹ và thân
  thở cùng nhịp 3.4 s; layer `blanket` (chăn) chỉ hiện ở sleep. Host lo việc nằm
  xoay, "z z Z" và đưa vào sleep sau 60 s không thao tác (không bao giờ khi reduced
  motion).
- Listening: sóng âm 1.2 s.
- Thinking: vòng sáng và 3 chấm nối tiếp, chu kỳ 1.5 s.
- Gentle: thở chậm 4 s.
- Explaining: tay nhấn 2 nhịp mỗi 3 s.
- Speaking (v0.5, lặp 2 s): tư thế Explaining, mắt mở, mày nhướn; miệng đổi 12 hình
  (`talk, open, rest, smile, o`) mỗi ~133 ms trong 1.6 s, rồi giữ `smile` 0.4 s.
  Chỉ dùng cho cuộc gọi thoại AI; dock không bao giờ đặt state này.
- Hero (v0.9, 1,9 s): ngồi lấy đà, bật 13 đơn vị co chân, vòng sáng và confetti nổ ở đỉnh, tiếp đất squash nặng, hai nắm đấm kép.

## Tái tạo

Không cần npm dependency để build:

```powershell
node build.mjs                      # ghi rig/scene.rml + capture/scene.rml
..\..\.artifacts\tools\rive\rive.exe .\rig --once   # rig/build/mam-v10.riv, unsigned, không đăng nhập; chép sang public/mam/mam-v10.riv
node capture.mjs                    # previews/*.png từ project capture (nền kem)
```

`sheet.mjs` và `edge.mjs` chỉ dùng để review. Hai script này cần Sharp qua
`SHARP_MODULE_PATH`.

`edge.mjs` kiểm tra không có pixel nào chạm mép khung. Đã chạy cho hero ở các
frame 4 đến 80, bước 4 frame: 0 pixel chạm mép.

Sửa `build.mjs` rồi chạy lại. Lệnh build ghi đè mọi chỉnh tay trong `scene.rml`.

## Giới hạn

- Đây là `.riv` unsigned để preview cục bộ. Chưa có `.rev` cho Rive Editor, chưa
  publish hay ký, vì các bước đó cần đăng nhập Rive.
- Chưa tích hợp vào web hoặc mobile MentalBridge.
- Miệng `talk` của Explaining là pose tĩnh. Miệng `speaking` đổi theo chu kỳ cố định, không đồng bộ âm thanh: chưa có lip-sync hay viseme.
- Chuyến bay rời dock của Hero (~1.4 s) là việc của app. Asset chỉ nhảy tại chỗ.
