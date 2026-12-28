#!/bin/bash
# Kayıtlı efektleri kaynaklarından tam kalitede keser: 48 kHz, stereo, 16 bit. (Kaynaklar: ASSETS_LICENSES.md)
# Kullanım: bash efektler.sh <kaynak klasörü: indir/, rpgham/> <çıktı klasörü>
T=$(realpath "$2"); cd "$1"
kes(){ local o=$1 i=$2 a=$3 l=$4 f=$5 in=${6:-0.004} st p g; [ $l = son ] && l=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $i | awk -v a=$a '{print $1-a}'); st=$(awk -v l=$l -v f=$f 'BEGIN{print l-f}')
 p=$(ffmpeg -hide_banner -ss $a -t $l -i $i -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(.*\) dB/\1/p'); g=$(awk -v p=$p 'BEGIN{printf "%.2f",-1.06-p}')
 ffmpeg -loglevel error -y -ss $a -t $l -i $i -af "afade=in:st=0:d=$in,afade=out:st=$st:d=$f,volume=${g}dB,aresample=48000" -ac 2 -ar 48000 -c:a pcm_s16le $T/$o.wav; }
C=indir/ses/crowd_shouting_0.ogg; R=indir/rpg
kes wall-break indir/ses/cannon_hit_wall_0.ogg 0 son 0.6 & kes crowd $C 0.3 4 1.6 0.18 & kes crowd2 $C 9 4 1.6 0.2 & kes crowd3 $C 17 4 1.6 0.2 & kes catapult $R/item_wood_01.ogg 0 son 0.06 &
kes stones1 $R/stones_02.ogg 0.05 son 0.08 & kes stones2 $R/stones_03.ogg 0 son 0.15 & kes stones3 $R/stones_01.ogg 0 son 0.08 & wait
kes steel1 $R/metal_02.ogg 0 son 0.04 & kes steel2 $R/metal_03.ogg 0 son 0.04 & kes steel3 $R/metal_01.ogg 0 son 0.04 & kes plant $R/wood_03.ogg 0 son 0.05 & kes cloth $R/book_03.ogg 0.5 son 0.15 & 
kes step1 $R/chain_02.ogg 0 son 0.1 & kes step2 $R/chain_01.ogg 0.03 son 0.1 & wait
for f in swing2 swing3 sword-unsheathe3 sword-unsheathe4 sword-unsheathe5 chainmail2 coin3 metal-small3; do kes $f rpgham/$f.wav 0 son 0.03 & done; wait
for f in $T/*.wav; do echo "$(basename $f) $(ffprobe -v error -show_entries stream=sample_rate,channels:format=duration -of csv=p=0 $f | tr '\n' ' ') $(ffmpeg -hide_banner -i $f -af volumedetect -f null - 2>&1 | grep -oE '(mean|max)_volume: [-0-9.]+' | tr '\n' ' ')"; done
