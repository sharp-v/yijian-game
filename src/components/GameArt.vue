<script setup>
defineProps({
  id: { type: String, required: true },
})
</script>

<template>
  <svg class="art-svg" viewBox="0 0 280 150" fill="none" aria-hidden="true">
    <template v-if="id === 'gomoku'">
      <circle cx="162" cy="75" r="60" fill="var(--jade)" opacity="0.05" />
      <rect x="61" y="9" width="158" height="132" rx="11" fill="#d8b87d" opacity="0.07" stroke="#d8b87d" stroke-opacity="0.22" />
      <g stroke="#d8b87d" stroke-opacity="0.22" stroke-width="0.8">
        <path d="M73 22h134M73 40h134M73 58h134M73 76h134M73 94h134M73 112h134M73 130h134" />
        <path d="M73 22v108M95 22v108M117 22v108M139 22v108M161 22v108M183 22v108M205 22v108" />
      </g>
      <g>
        <circle cx="117" cy="58" r="9.5" fill="#0c1210" stroke="#4b5a50" stroke-width="1" />
        <circle cx="139" cy="58" r="9.5" fill="#ece5d5" />
        <circle cx="161" cy="76" r="9.5" fill="#0c1210" stroke="#4b5a50" stroke-width="1" />
        <circle cx="139" cy="76" r="9.5" fill="#ece5d5" />
        <circle cx="117" cy="76" r="9.5" fill="#0c1210" stroke="#4b5a50" stroke-width="1" />
        <circle cx="161" cy="58" r="9.5" fill="#ece5d5" />
        <circle cx="183" cy="94" r="9.5" fill="#0c1210" stroke="#4b5a50" stroke-width="1" />
      </g>
      <circle cx="183" cy="94" r="2" fill="#e58c78" />
      <path d="M117 58 183 94" stroke="var(--jade)" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="3 5" />
      <circle cx="238" cy="30" r="3" fill="var(--jade)" opacity="0.55" />
      <circle cx="46" cy="118" r="2" fill="#d8b87d" opacity="0.5" />
    </template>

    <template v-else-if="id === 'xiangqi'">
      <circle cx="150" cy="75" r="64" fill="#e2b96f" opacity="0.055" />
      <rect x="58" y="8" width="164" height="134" rx="10" fill="var(--gold)" opacity="0.055" stroke="var(--gold)" stroke-opacity="0.24" />
      <g stroke="var(--gold)" stroke-opacity="0.25" stroke-width="0.8">
        <path d="M72 20h136M72 33h136M72 46h136M72 59h136M72 85h136M72 98h136M72 111h136M72 124h136" />
        <path d="M72 20v104M89 20v104M106 20v104M123 20v104M140 20v39M140 85v39M157 20v104M174 20v104M191 20v104M208 20v104" />
        <path d="m123 46 34 26M157 46l-34 26M123 85l34 26M157 85l-34 26" opacity="0.7" />
      </g>
      <text x="140" y="78" fill="#c3a872" opacity="0.62" font-size="7" text-anchor="middle" font-family="serif" letter-spacing="2">楚 河 汉 界</text>
      <g>
        <circle cx="157" cy="46" r="14" fill="#16120c" stroke="var(--gold)" stroke-width="1.4" />
        <text x="157" y="51" fill="#e2c583" font-size="13" text-anchor="middle" font-family="serif">将</text>
        <circle cx="106" cy="111" r="14" fill="#e8ddc5" stroke="#a8463d" stroke-width="1.4" />
        <text x="106" y="116" fill="#a8463d" font-size="13" text-anchor="middle" font-family="serif">帅</text>
        <circle cx="174" cy="98" r="12" fill="#d9ccb4" stroke="#a8463d" stroke-width="1.2" />
        <text x="174" y="102" fill="#a8463d" font-size="11" text-anchor="middle" font-family="serif">马</text>
        <circle cx="123" cy="33" r="12" fill="#16120c" stroke="#b99b63" stroke-width="1.2" />
        <text x="123" y="37" fill="#d9bd84" font-size="11" text-anchor="middle" font-family="serif">炮</text>
      </g>
      <circle cx="238" cy="36" r="2.5" fill="#e2b96f" opacity="0.6" />
      <circle cx="45" cy="112" r="2.5" fill="#d97164" opacity="0.55" />
    </template>

    <template v-else-if="id === 'mahjong'">
      <circle cx="150" cy="76" r="66" fill="#b8d68f" opacity="0.05" />
      <ellipse cx="142" cy="128" rx="86" ry="12" fill="#0a1710" opacity="0.4" />
      <g transform="rotate(-10 96 75)">
        <rect x="69" y="35" width="52" height="78" rx="6" fill="#e8ddc5" opacity="0.72" />
        <rect x="71" y="37" width="48" height="74" rx="5" fill="none" stroke="#8a6f4a" stroke-opacity="0.36" />
        <text x="95" y="66" fill="#38725a" font-size="19" text-anchor="middle" font-family="serif" font-weight="600">發</text>
        <text x="95" y="96" fill="#8a6f4a" font-size="8" text-anchor="middle" font-family="monospace">FAT</text>
      </g>
      <g transform="rotate(9 190 75)">
        <rect x="163" y="31" width="52" height="78" rx="6" fill="#e8ddc5" opacity="0.72" />
        <rect x="165" y="33" width="48" height="74" rx="5" fill="none" stroke="#8a6f4a" stroke-opacity="0.36" />
        <text x="189" y="62" fill="#a8463d" font-size="19" text-anchor="middle" font-family="serif" font-weight="600">中</text>
        <g fill="none" stroke="#a8463d" stroke-opacity="0.6">
          <rect x="179" y="75" width="20" height="20" rx="2" />
          <path d="M189 78v14M182 85h14" />
        </g>
      </g>
      <g>
        <rect x="112" y="24" width="58" height="88" rx="7" fill="#f3ead9" stroke="#b89a71" stroke-width="0.9" />
        <rect x="115" y="27" width="52" height="82" rx="5" fill="none" stroke="#b89a71" stroke-opacity="0.24" />
        <text x="141" y="52" fill="#233b2d" font-size="14" text-anchor="middle" font-family="serif" font-weight="600">九</text>
        <text x="141" y="70" fill="#233b2d" font-size="20" text-anchor="middle" font-family="serif">万</text>
        <g fill="#38725a">
          <circle cx="126" cy="87" r="3" />
          <circle cx="138" cy="87" r="3" />
          <circle cx="150" cy="87" r="3" />
          <circle cx="156" cy="96" r="2" />
          <circle cx="144" cy="96" r="2" />
          <circle cx="132" cy="96" r="2" />
        </g>
      </g>
      <g opacity="0.7">
        <circle cx="227" cy="112" r="8" fill="#b8d68f" opacity="0.14" />
        <text x="227" y="115" fill="#b8d68f" font-size="7" text-anchor="middle" font-family="serif">胡</text>
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#b8d68f" opacity="0.55" />
      <circle cx="45" cy="108" r="2.5" fill="#e58c78" opacity="0.45" />
    </template>

    <template v-else-if="id === 'doudizhu'">
      <circle cx="150" cy="80" r="66" fill="#e58c78" opacity="0.05" />
      <g transform="rotate(-13 110 78)">
        <rect x="87" y="31" width="52" height="78" rx="6" fill="#d9c9af" opacity="0.7" />
        <rect x="89" y="33" width="48" height="74" rx="5" fill="none" stroke="#8c6c50" stroke-opacity="0.4" />
        <text x="97" y="49" fill="#a8463d" font-size="10" font-family="serif">A</text>
        <text x="97" y="61" fill="#a8463d" font-size="11">♥</text>
      </g>
      <g transform="rotate(13 178 78)">
        <rect x="152" y="31" width="52" height="78" rx="6" fill="#d9c9af" opacity="0.7" />
        <rect x="154" y="33" width="48" height="74" rx="5" fill="none" stroke="#8c6c50" stroke-opacity="0.4" />
        <text x="162" y="49" fill="#171a17" font-size="10" font-family="serif">K</text>
        <text x="162" y="61" fill="#171a17" font-size="11">♠</text>
      </g>
      <rect x="119" y="26" width="54" height="82" rx="6" fill="#f0e6d3" stroke="#b89a71" stroke-width="0.8" />
      <text x="127" y="44" fill="#a8463d" font-size="12" font-family="serif" font-weight="600">2</text>
      <text x="127" y="57" fill="#a8463d" font-size="13">♦</text>
      <text x="146" y="93" fill="#a8463d" font-size="22" text-anchor="middle" font-family="serif" opacity="0.9">王</text>
      <circle cx="146" cy="102" r="6" fill="none" stroke="#a8463d" stroke-opacity="0.4" stroke-width="0.8" />
      <g opacity="0.65">
        <circle cx="226" cy="112" r="8" fill="#e58c78" opacity="0.15" />
        <text x="226" y="115" fill="#e58c78" font-size="7" text-anchor="middle" font-family="serif">地主</text>
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#e58c78" opacity="0.55" />
    </template>

    <template v-else-if="id === 'tictactoe'">
      <circle cx="146" cy="75" r="62" fill="#9fd0a8" opacity="0.05" />
      <rect x="84" y="14" width="124" height="122" rx="9" fill="#9fd0a8" opacity="0.04" stroke="#9fd0a8" stroke-opacity="0.22" />
      <g stroke="#9fd0a8" stroke-opacity="0.24" stroke-width="1">
        <path d="M125 14v122M166 14v122M84 54h124M84 95h124" />
      </g>
      <g fill="none" stroke-linecap="round" stroke-width="3">
        <path d="M99 29l17 17M116 29l-17 17" stroke="#9fe0bc" />
        <circle cx="146" cy="38" r="12" stroke="#e1c689" />
        <path d="M183 28l18 18M201 28l-18 18" stroke="#9fe0bc" />
        <circle cx="105" cy="74" r="12" stroke="#e1c689" />
        <path d="M139 66l18 18M157 66l-18 18" stroke="#9fe0bc" />
        <circle cx="187" cy="74" r="12" stroke="#e1c689" />
        <path d="M99 116l17 17M116 116l-17 17" stroke="#9fe0bc" />
        <circle cx="146" cy="124" r="12" stroke="#e1c689" />
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#9fd0a8" opacity="0.55" />
    </template>

    <template v-else-if="id === 'sudoku'">
      <circle cx="146" cy="75" r="62" fill="#8fb8d8" opacity="0.05" />
      <rect x="76" y="10" width="132" height="130" rx="8" fill="#8fb8d8" opacity="0.035" stroke="#8fb8d8" stroke-opacity="0.22" />
      <g stroke="#8fb8d8" stroke-opacity="0.16" stroke-width="0.8">
        <path d="M76 25h132M76 40h132M76 55h132M76 70h132M76 85h132M76 100h132M76 115h132M76 130h132" />
        <path d="M91 10v130M106 10v130M121 10v130M136 10v130M151 10v130M166 10v130M181 10v130M196 10v130" />
        <path d="M120 10v130M164 10v130M76 54h132M76 98h132" stroke-opacity="0.38" stroke-width="1.2" />
      </g>
      <g font-family="Georgia, serif" font-size="10" text-anchor="middle" fill="#b7d6ea">
        <text x="99" y="35">5</text>
        <text x="129" y="35">3</text>
        <text x="174" y="35">7</text>
        <text x="99" y="65">6</text>
        <text x="144" y="65">1</text>
        <text x="189" y="65">9</text>
        <text x="114" y="80">9</text>
        <text x="159" y="80">8</text>
        <text x="189" y="80">6</text>
        <text x="99" y="110">8</text>
        <text x="144" y="110">6</text>
        <text x="174" y="110">3</text>
        <text x="129" y="125">4</text>
        <text x="159" y="125">7</text>
        <text x="189" y="125">1</text>
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#8fb8d8" opacity="0.55" />
      <circle cx="45" cy="112" r="2.5" fill="#9fd0a8" opacity="0.45" />
    </template>

    <template v-else-if="id === 'whack'">
      <circle cx="146" cy="75" r="62" fill="#e2b96f" opacity="0.05" />
      <g fill="#2c4d38" stroke="#e2b96f" stroke-opacity="0.18">
        <ellipse cx="100" cy="60" rx="26" ry="10" />
        <ellipse cx="170" cy="52" rx="26" ry="10" />
        <ellipse cx="135" cy="106" rx="26" ry="10" />
        <ellipse cx="200" cy="108" rx="26" ry="10" />
        <ellipse cx="70" cy="112" rx="26" ry="10" />
      </g>
      <g transform="translate(170 52)">
        <ellipse cx="0" cy="14" rx="22" ry="7" fill="#0b1710" />
        <path d="M-18 10C-20-12-8-24 0-24S20-12 18 10Z" fill="#c39161" />
        <circle cx="-8" cy="-8" r="6" fill="#8f5e3a" />
        <circle cx="8" cy="-8" r="6" fill="#8f5e3a" />
        <circle cx="-6" cy="-6" r="1.6" fill="#24170e" />
        <circle cx="6" cy="-6" r="1.6" fill="#24170e" />
        <ellipse cx="0" cy="2" rx="4" ry="3" fill="#5e3822" />
      </g>
      <g stroke="#e2b96f" stroke-linecap="round" stroke-width="1.4" opacity="0.45">
        <path d="M207 28l12-9M213 44l15-2" />
        <path d="M79 37l-11-8M72 52l-14 2" />
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#e2b96f" opacity="0.55" />
    </template>

    <template v-else-if="id === 'connect4'">
      <circle cx="150" cy="75" r="62" fill="#8fb8d8" opacity="0.05" />
      <rect x="62" y="28" width="156" height="96" rx="9" fill="#164335" opacity="0.42" stroke="#8fb8d8" stroke-opacity="0.24" />
      <g>
        <g fill="#0b2119">
          <circle v-for="n in 21" :key="n" :cx="80 + ((n - 1) % 7) * 20" :cy="48 + Math.floor((n - 1) / 7) * 20" r="7" />
        </g>
        <circle cx="80" cy="108" r="7" fill="#18211b" stroke="#8fb8d8" stroke-opacity="0.35" />
        <circle cx="100" cy="108" r="7" fill="#18211b" stroke="#8fb8d8" stroke-opacity="0.35" />
        <circle cx="120" cy="108" r="7" fill="#18211b" stroke="#8fb8d8" stroke-opacity="0.35" />
        <circle cx="140" cy="108" r="7" fill="#eee6d6" />
        <circle cx="160" cy="108" r="7" fill="#eee6d6" />
        <circle cx="180" cy="108" r="7" fill="#eee6d6" />
        <circle cx="200" cy="108" r="7" fill="#eee6d6" />
      </g>
      <g fill="#eee6d6" opacity="0.9">
        <circle cx="100" cy="88" r="7" />
        <circle cx="120" cy="88" r="7" />
        <circle cx="140" cy="88" r="7" />
      </g>
      <g fill="#18211b" stroke="#8fb8d8" stroke-opacity="0.25">
        <circle cx="160" cy="88" r="7" />
        <circle cx="180" cy="88" r="7" />
      </g>
      <path d="M92 118h110" stroke="#8fb8d8" stroke-opacity="0.22" stroke-dasharray="3 5" />
      <circle cx="238" cy="34" r="2.5" fill="#8fb8d8" opacity="0.55" />
    </template>

    <template v-else-if="id === 'reversi'">
      <circle cx="148" cy="75" r="64" fill="#b6a4e0" opacity="0.05" />
      <rect x="66" y="14" width="148" height="122" rx="10" fill="#1b382b" opacity="0.5" stroke="#b6a4e0" stroke-opacity="0.22" />
      <g stroke="#b6a4e0" stroke-opacity="0.12">
        <path d="M66 44h148M66 74h148M66 104h148M92 14v122M118 14v122M144 14v122M170 14v122M196 14v122" />
      </g>
      <g>
        <circle cx="105" cy="59" r="11" fill="#18211b" stroke="#b6a4e0" stroke-opacity="0.3" />
        <circle cx="131" cy="59" r="11" fill="#eee6d6" />
        <circle cx="157" cy="59" r="11" fill="#18211b" stroke="#b6a4e0" stroke-opacity="0.3" />
        <circle cx="183" cy="59" r="11" fill="#eee6d6" />
        <circle cx="105" cy="89" r="11" fill="#eee6d6" />
        <circle cx="131" cy="89" r="11" fill="#18211b" stroke="#b6a4e0" stroke-opacity="0.3" />
        <circle cx="157" cy="89" r="11" fill="#eee6d6" />
        <circle cx="183" cy="89" r="11" fill="#18211b" stroke="#b6a4e0" stroke-opacity="0.3" />
        <circle cx="105" cy="119" r="11" fill="#18211b" stroke="#b6a4e0" stroke-opacity="0.3" />
        <circle cx="131" cy="119" r="11" fill="#eee6d6" />
        <circle cx="157" cy="119" r="11" fill="#18211b" stroke="#b6a4e0" stroke-opacity="0.3" />
        <circle cx="183" cy="119" r="11" fill="#eee6d6" />
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#b6a4e0" opacity="0.55" />
      <circle cx="46" cy="112" r="2.5" fill="#8fb8d8" opacity="0.45" />
    </template>

    <template v-else-if="id === 'space'">
      <circle cx="150" cy="75" r="64" fill="#8fb8d8" opacity="0.05" />
      <g fill="#d6e8ee">
        <circle cx="62" cy="32" r="1.4" opacity="0.6" />
        <circle cx="238" cy="44" r="1.8" opacity="0.55" />
        <circle cx="88" cy="108" r="1.2" opacity="0.5" />
        <circle cx="206" cy="116" r="1.6" opacity="0.55" />
        <circle cx="42" cy="78" r="1" opacity="0.4" />
        <circle cx="250" cy="92" r="1" opacity="0.4" />
      </g>
      <g transform="translate(145 112)">
        <path d="M0-22 12 10 0 3-12 10Z" fill="#d8ead9" />
        <path d="M-12 10 0 3 12 10 0 16Z" fill="var(--jade)" opacity="0.8" />
        <path d="M-2 15h4v8h-4z" fill="#e58c78" opacity="0.8" />
      </g>
      <g fill="#e2b96f">
        <path d="M100 45 111 57 100 69 89 57Z" opacity="0.75" />
        <path d="M190 38 198 47 190 56 182 47Z" opacity="0.6" />
      </g>
      <g stroke="#8fd6c2" stroke-width="1.6" stroke-linecap="round" opacity="0.8">
        <path d="M145 90v-24M133 76l12-10 12 10" />
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#8fb8d8" opacity="0.55" />
    </template>

    <template v-else-if="id === 'tetris'">
      <circle cx="150" cy="75" r="62" fill="#8fd6c2" opacity="0.05" />
      <rect x="91" y="8" width="98" height="134" rx="9" fill="#8fd6c2" opacity="0.04" stroke="#8fd6c2" stroke-opacity="0.2" />
      <g opacity="0.32" stroke="#8fd6c2" stroke-width="0.5">
        <path d="M107 8v134M123 8v134M139 8v134M155 8v134M171 8v134M91 25h98M91 42h98M91 59h98M91 76h98M91 93h98M91 110h98M91 127h98" />
      </g>
      <g>
        <rect x="107" y="94" width="16" height="16" fill="#8fd6c2" opacity="0.85" />
        <rect x="123" y="94" width="16" height="16" fill="#8fd6c2" opacity="0.85" />
        <rect x="139" y="94" width="16" height="16" fill="#8fd6c2" opacity="0.85" />
        <rect x="139" y="78" width="16" height="16" fill="#8fd6c2" opacity="0.85" />
        <rect x="123" y="62" width="16" height="16" fill="#e8c07a" opacity="0.85" />
        <rect x="123" y="46" width="16" height="16" fill="#e8c07a" opacity="0.85" />
        <rect x="139" y="46" width="16" height="16" fill="#e8c07a" opacity="0.85" />
        <rect x="155" y="46" width="16" height="16" fill="#e8c07a" opacity="0.85" />
      </g>
      <g opacity="0.55">
        <rect x="217" y="27" width="22" height="22" rx="4" fill="#b6a4e0" opacity="0.4" />
        <rect x="214" y="57" width="28" height="12" rx="3" fill="#8fb8d8" opacity="0.42" />
        <rect x="221" y="77" width="14" height="14" rx="3" fill="#e58c78" opacity="0.4" />
      </g>
      <circle cx="238" cy="110" r="2.5" fill="#8fd6c2" opacity="0.5" />
    </template>

    <template v-else-if="id === 'breakout'">
      <circle cx="150" cy="75" r="62" fill="#e2b96f" opacity="0.05" />
      <g>
        <rect x="57" y="28" width="34" height="12" rx="3" fill="#e58c78" opacity="0.7" />
        <rect x="97" y="28" width="34" height="12" rx="3" fill="#e2b96f" opacity="0.7" />
        <rect x="137" y="28" width="34" height="12" rx="3" fill="#b8d68f" opacity="0.7" />
        <rect x="177" y="28" width="34" height="12" rx="3" fill="#8fd6c2" opacity="0.7" />
        <rect x="217" y="28" width="34" height="12" rx="3" fill="#8fb8d8" opacity="0.7" />
        <rect x="57" y="46" width="34" height="12" rx="3" fill="#e2b96f" opacity="0.45" />
        <rect x="97" y="46" width="34" height="12" rx="3" fill="#b8d68f" opacity="0.45" />
        <rect x="137" y="46" width="34" height="12" rx="3" fill="#8fd6c2" opacity="0.45" />
        <rect x="177" y="46" width="34" height="12" rx="3" fill="#8fb8d8" opacity="0.45" />
        <rect x="217" y="46" width="34" height="12" rx="3" fill="#e58c78" opacity="0.45" />
        <rect x="77" y="64" width="34" height="12" rx="3" fill="#b8d68f" opacity="0.28" />
        <rect x="117" y="64" width="34" height="12" rx="3" fill="#8fd6c2" opacity="0.28" />
        <rect x="157" y="64" width="34" height="12" rx="3" fill="#8fb8d8" opacity="0.28" />
        <rect x="197" y="64" width="34" height="12" rx="3" fill="#e2b96f" opacity="0.28" />
      </g>
      <rect x="113" y="122" width="58" height="9" rx="4" fill="#e8e0cd" opacity="0.8" />
      <circle cx="164" cy="92" r="6" fill="#f1e7d4" />
      <path d="M164 99c10 8 17 12 24 13" stroke="#e2b96f" stroke-width="1" stroke-dasharray="3 4" opacity="0.45" />
      <circle cx="238" cy="34" r="2.5" fill="#e2b96f" opacity="0.55" />
    </template>

    <template v-else-if="id === 'fifteen'">
      <circle cx="145" cy="75" r="62" fill="#b6a4e0" opacity="0.05" />
      <rect x="76" y="10" width="132" height="130" rx="9" fill="#b6a4e0" opacity="0.035" stroke="#b6a4e0" stroke-opacity="0.2" />
      <g font-family="Georgia, serif" font-size="15" text-anchor="middle" fill="#d8d0ec">
        <g opacity="0.7">
          <rect x="84" y="18" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="97" y="37">1</text>
          <rect x="114" y="18" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="127" y="37">2</text>
          <rect x="144" y="18" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="157" y="37">3</text>
          <rect x="84" y="48" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="97" y="67">5</text>
          <rect x="114" y="48" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="127" y="67">6</text>
          <rect x="144" y="48" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="157" y="67">7</text>
          <rect x="84" y="78" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="97" y="97">9</text>
          <rect x="114" y="78" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="127" y="97">10</text>
          <rect x="144" y="78" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.12" />
          <text x="157" y="97">11</text>
        </g>
        <rect x="174" y="78" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.04" stroke="#b6a4e0" stroke-opacity="0.2" stroke-dasharray="3 3" />
        <g opacity="0.5">
          <rect x="84" y="108" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.1" />
          <text x="97" y="127">13</text>
          <rect x="114" y="108" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.1" />
          <text x="127" y="127">14</text>
          <rect x="144" y="108" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.1" />
          <text x="157" y="127">15</text>
          <rect x="174" y="108" width="26" height="26" rx="4" fill="#b6a4e0" opacity="0.1" />
          <text x="187" y="127">12</text>
        </g>
      </g>
      <circle cx="238" cy="36" r="2.5" fill="#b6a4e0" opacity="0.55" />
    </template>

    <template v-else-if="id === 'game2048'">
      <circle cx="145" cy="78" r="62" fill="#e8c07a" opacity="0.05" />
      <rect x="84" y="10" width="112" height="130" rx="11" fill="#e8c07a" opacity="0.06" stroke="#e8c07a" stroke-opacity="0.2" />
      <g>
        <rect x="94" y="20" width="44" height="44" rx="7" fill="#cfb079" opacity="0.22" stroke="#e8c07a" stroke-opacity="0.35" />
        <text x="116" y="48" fill="#f0d7a4" font-size="17" text-anchor="middle" font-family="Georgia, serif">2</text>
        <rect x="142" y="20" width="44" height="44" rx="7" fill="#d8b06a" opacity="0.3" stroke="#e8c07a" stroke-opacity="0.4" />
        <text x="164" y="48" fill="#ffe9bd" font-size="17" text-anchor="middle" font-family="Georgia, serif">4</text>
        <rect x="94" y="68" width="44" height="44" rx="7" fill="#e0a865" opacity="0.42" />
        <text x="116" y="96" fill="#2a1d0e" font-size="17" text-anchor="middle" font-family="Georgia, serif">8</text>
        <rect x="142" y="68" width="44" height="44" rx="7" fill="#e8c07a" opacity="0.66" />
        <text x="164" y="96" fill="#2a1d0e" font-size="15" text-anchor="middle" font-family="Georgia, serif">16</text>
        <rect x="94" y="116" width="44" height="14" rx="4" fill="#e8c07a" opacity="0.08" />
        <rect x="142" y="116" width="44" height="14" rx="4" fill="#e8c07a" opacity="0.08" />
      </g>
      <g stroke="#e8c07a" stroke-opacity="0.28" stroke-width="1.2" stroke-linecap="round">
        <path d="M224 66h-18m0 0 6-6m-6 6 6 6" />
        <path d="M224 78v18m0 0-6-6m6 6 6-6" />
      </g>
      <circle cx="238" cy="34" r="2.5" fill="#e8c07a" opacity="0.5" />
    </template>

    <template v-else-if="id === 'snake'">
      <circle cx="150" cy="75" r="65" fill="#8fd694" opacity="0.05" />
      <rect x="60" y="9" width="160" height="132" rx="12" fill="#8fd694" opacity="0.035" stroke="#8fd694" stroke-opacity="0.17" />
      <g fill="#8fd694" opacity="0.16">
        <circle v-for="n in 28" :key="n" :cx="74 + ((n - 1) % 7) * 23" :cy="23 + Math.floor((n - 1) / 7) * 23" r="1.3" />
      </g>
      <path d="M80 113h28V91h23V69h23v23h23" stroke="#8fd694" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity="0.75" />
      <path d="M80 113h28V91h23V69h23v23h23" stroke="#d6ffdb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.2" />
      <rect x="176" y="80" width="23" height="23" rx="7" fill="#a9e6ad" />
      <circle cx="183" cy="87" r="2" fill="#0d1a12" />
      <circle cx="192" cy="87" r="2" fill="#0d1a12" />
      <circle cx="205" cy="47" r="8" fill="#e58c78" opacity="0.9" />
      <path d="M205 41c2-3 5-3 6-5" stroke="#8fd694" stroke-width="1.5" stroke-linecap="round" />
      <text x="80" y="38" fill="#8fd694" opacity="0.65" font-size="8" font-family="monospace" letter-spacing="1">SCORE 120</text>
    </template>

    <template v-else-if="id === 'memory'">
      <circle cx="150" cy="75" r="62" fill="#b6a4e0" opacity="0.055" />
      <g transform="rotate(-7 106 62)">
        <rect x="79" y="30" width="54" height="64" rx="7" fill="#b6a4e0" opacity="0.1" stroke="#b6a4e0" stroke-opacity="0.32" />
        <circle cx="106" cy="62" r="13" fill="none" stroke="#b6a4e0" stroke-opacity="0.45" />
        <path d="M106 54v16M98 62h16" stroke="#b6a4e0" stroke-opacity="0.35" stroke-width="1" />
      </g>
      <g transform="rotate(6 165 62)">
        <rect x="138" y="30" width="54" height="64" rx="7" fill="#efe7dc" />
        <text x="165" y="72" fill="#5d5170" font-size="24" text-anchor="middle" font-family="serif">月</text>
      </g>
      <g transform="rotate(5 111 113)">
        <rect x="84" y="81" width="54" height="64" rx="7" fill="#efe7dc" />
        <text x="111" y="123" fill="#9b6b45" font-size="24" text-anchor="middle" font-family="serif">日</text>
      </g>
      <g transform="rotate(-6 170 113)">
        <rect x="143" y="81" width="54" height="64" rx="7" fill="#b6a4e0" opacity="0.1" stroke="#b6a4e0" stroke-opacity="0.32" />
        <circle cx="170" cy="113" r="13" fill="none" stroke="#b6a4e0" stroke-opacity="0.45" />
        <path d="M170 105v16M162 113h16" stroke="#b6a4e0" stroke-opacity="0.35" stroke-width="1" />
      </g>
      <circle cx="236" cy="40" r="2.5" fill="#b6a4e0" opacity="0.55" />
      <text x="235" y="119" fill="#b6a4e0" opacity="0.45" font-size="8" font-family="monospace">PAIRS</text>
    </template>

    <template v-else-if="id === 'minesweeper'">
      <circle cx="145" cy="75" r="62" fill="#8fb8d8" opacity="0.05" />
      <rect x="66" y="14" width="148" height="122" rx="9" fill="#8fb8d8" opacity="0.035" stroke="#8fb8d8" stroke-opacity="0.2" />
      <g stroke="#8fb8d8" stroke-opacity="0.14">
        <path d="M66 38h148M66 62h148M66 86h148M66 110h148M91 14v122M116 14v122M141 14v122M166 14v122M191 14v122" />
      </g>
      <g font-family="monospace" font-size="12" text-anchor="middle">
        <text x="79" y="32" fill="#8fb8d8" opacity="0.55">1</text>
        <text x="104" y="56" fill="#9fd0a8" opacity="0.8">2</text>
        <text x="129" y="80" fill="#8fb8d8" opacity="0.55">1</text>
        <text x="179" y="56" fill="#e5c27f" opacity="0.85">3</text>
        <text x="204" y="104" fill="#9fd0a8" opacity="0.8">2</text>
      </g>
      <g>
        <circle cx="154" cy="103" r="10" fill="#0e1512" stroke="#e58c78" stroke-opacity="0.6" />
        <path d="M154 97v12M148 103h12M150 99l8 8M158 99l-8 8" stroke="#e58c78" stroke-width="1.2" stroke-linecap="round" opacity="0.8" />
      </g>
      <g>
        <path d="M215 75v16" stroke="#8fb8d8" stroke-width="1.4" stroke-linecap="round" />
        <path d="M215 75l-9 3 9 3z" fill="#e58c78" />
        <path d="M207 91h16" stroke="#8fb8d8" stroke-width="1.4" stroke-linecap="round" opacity="0.65" />
      </g>
      <circle cx="238" cy="32" r="2.5" fill="#8fb8d8" opacity="0.5" />
    </template>
    <template v-else-if="id === 'battleship'">
      <circle cx="146" cy="75" r="64" fill="#6fa8dc" opacity="0.06" />
      <rect x="63" y="12" width="154" height="126" rx="9" fill="#6fa8dc" opacity="0.035" stroke="#6fa8dc" stroke-opacity="0.22" />
      <g stroke="#6fa8dc" stroke-opacity="0.14">
        <path d="M63 37h154M63 62h154M63 87h154M63 112h154M88 12v126M113 12v126M138 12v126M163 12v126M188 12v126" />
      </g>
      <g opacity="0.6">
        <rect x="88" y="37" width="25" height="8" rx="2" fill="#d9b979" opacity="0.35" stroke="#d9b979" stroke-opacity="0.65" />
        <rect x="138" y="87" width="50" height="8" rx="2" fill="#d9b979" opacity="0.22" stroke="#d9b979" stroke-opacity="0.45" />
      </g>
      <g>
        <circle cx="113" cy="62" r="5" fill="#d97164" opacity="0.8" />
        <path d="m109 58 8 8m0-8-8 8" stroke="#e29b90" stroke-width="1" />
        <circle cx="188" cy="37" r="3" fill="#8fb8d8" opacity="0.5" />
        <circle cx="163" cy="112" r="3" fill="#8fb8d8" opacity="0.5" />
      </g>
      <path d="M208 100c8-14 22-22 38-22" stroke="#6fa8dc" stroke-opacity="0.22" stroke-dasharray="3 5" />
      <circle cx="238" cy="31" r="2.5" fill="#6fa8dc" opacity="0.55" />
    </template>

    <template v-else-if="id === 'lightsout'">
      <circle cx="145" cy="75" r="62" fill="#e8c07a" opacity="0.045" />
      <rect x="76" y="15" width="128" height="120" rx="13" fill="#e8c07a" opacity="0.03" stroke="#e8c07a" stroke-opacity="0.16" />
      <g>
        <circle cx="101" cy="40" r="10" fill="#e8c07a" opacity="0.9" />
        <circle cx="126" cy="40" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="151" cy="40" r="10" fill="#e8c07a" opacity="0.9" />
        <circle cx="176" cy="40" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="101" cy="65" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="126" cy="65" r="10" fill="#e8c07a" opacity="0.9" />
        <circle cx="151" cy="65" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="176" cy="65" r="10" fill="#e8c07a" opacity="0.9" />
        <circle cx="101" cy="90" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="126" cy="90" r="10" fill="#e8c07a" opacity="0.35" />
        <circle cx="151" cy="90" r="10" fill="#e8c07a" opacity="0.9" />
        <circle cx="176" cy="90" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="101" cy="115" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="126" cy="115" r="10" fill="#e8c07a" opacity="0.9" />
        <circle cx="151" cy="115" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
        <circle cx="176" cy="115" r="10" fill="#e8c07a" opacity="0.13" stroke="#e8c07a" stroke-opacity="0.28" />
      </g>
      <circle cx="238" cy="32" r="2.5" fill="#e8c07a" opacity="0.55" />
    </template>

    <template v-else-if="id === 'mastermind'">
      <circle cx="145" cy="75" r="62" fill="#b6a4e0" opacity="0.055" />
      <rect x="70" y="20" width="140" height="110" rx="11" fill="#b6a4e0" opacity="0.03" stroke="#b6a4e0" stroke-opacity="0.18" />
      <g>
        <circle cx="100" cy="48" r="10" fill="#d86f5f" opacity="0.85" />
        <circle cx="128" cy="48" r="10" fill="#d9b979" opacity="0.85" />
        <circle cx="156" cy="48" r="10" fill="#7fd6ad" opacity="0.85" />
        <circle cx="184" cy="48" r="10" fill="#7db8ff" opacity="0.85" />
        <circle cx="100" cy="82" r="10" fill="#7fd6ad" opacity="0.35" stroke="#7fd6ad" stroke-opacity="0.5" />
        <circle cx="128" cy="82" r="10" fill="#d86f5f" opacity="0.35" stroke="#d86f5f" stroke-opacity="0.5" />
        <circle cx="156" cy="82" r="10" fill="#b6a4e0" opacity="0.75" />
        <circle cx="184" cy="82" r="10" fill="#d9b979" opacity="0.75" />
      </g>
      <g transform="translate(202 39)">
        <circle cx="0" cy="0" r="4" fill="#e9e4d6" />
        <circle cx="10" cy="0" r="4" fill="none" stroke="#e9e4d6" stroke-opacity="0.7" />
        <circle cx="20" cy="0" r="4" fill="none" stroke="#e9e4d6" stroke-opacity="0.35" />
        <circle cx="0" cy="10" r="4" fill="#e9e4d6" />
      </g>
      <circle cx="238" cy="31" r="2.5" fill="#b6a4e0" opacity="0.55" />
      <text x="140" y="127" fill="#b6a4e0" opacity="0.42" font-size="8" text-anchor="middle" font-family="monospace" letter-spacing="2">4 / 10</text>
    </template>

    <template v-else-if="id === 'pegsolitaire'">
      <circle cx="145" cy="75" r="62" fill="#9fd0a8" opacity="0.045" />
      <g transform="translate(70 8)">
        <g v-for="row in 7" :key="row">
          <g v-for="col in 7" :key="col">
            <template v-if="(row >= 3 && row <= 5) || (col >= 3 && col <= 5)">
              <rect :x="(col - 1) * 19" :y="(row - 1) * 19" width="15" height="15" rx="4" fill="#9fd0a8" opacity="0.06" stroke="#9fd0a8" stroke-opacity="0.18" />
              <circle
                v-if="!(row === 4 && col === 4)"
                :cx="(col - 1) * 19 + 7.5"
                :cy="(row - 1) * 19 + 7.5"
                r="5.5"
                fill="#d9b979"
                opacity="0.72"
              />
            </template>
          </g>
        </g>
      </g>
      <circle cx="238" cy="32" r="2.5" fill="#9fd0a8" opacity="0.55" />
      <text x="238" y="113" fill="#9fd0a8" opacity="0.42" font-size="8" font-family="monospace">32→1</text>
    </template>
    <template v-else-if="id === 'chess'">
      <circle cx="145" cy="75" r="64" fill="#d8c08a" opacity="0.05" />
      <rect x="75" y="10" width="130" height="130" rx="8" fill="#d8c08a" opacity="0.04" stroke="#d8c08a" stroke-opacity="0.25" />
      <g>
        <g v-for="row in 8" :key="row">
          <g v-for="col in 8" :key="col">
            <rect
              :x="78 + (col - 1) * 15.5"
              :y="13 + (row - 1) * 15.5"
              width="15.5"
              height="15.5"
              :fill="(row + col) % 2 === 0 ? '#d8c08a' : '#1b251d'"
              :opacity="(row + col) % 2 === 0 ? 0.14 : 0.4"
            />
          </g>
        </g>
      </g>
      <g font-family="serif" text-anchor="middle" font-size="13">
        <text x="93" y="100" fill="#ece3ce">♔</text>
        <text x="124" y="100" fill="#ece3ce">♕</text>
        <text x="155" y="100" fill="#ece3ce">♖</text>
        <text x="186" y="100" fill="#1b211b">♚</text>
        <text x="201" y="100" fill="#1b211b">♛</text>
        <text x="93" y="38" fill="#1b211b">♟</text>
        <text x="124" y="38" fill="#1b211b">♞</text>
        <text x="155" y="38" fill="#1b211b">♝</text>
        <text x="186" y="38" fill="#ece3ce">♘</text>
      </g>
      <circle cx="238" cy="32" r="2.5" fill="#d8c08a" opacity="0.55" />
      <text x="238" y="115" fill="#d8c08a" opacity="0.42" font-size="8" font-family="monospace">1.e4</text>
    </template>

    <template v-else-if="id === 'checkers'">
      <circle cx="145" cy="75" r="62" fill="#d98b72" opacity="0.05" />
      <rect x="76" y="9" width="128" height="128" rx="9" fill="#d98b72" opacity="0.04" stroke="#d98b72" stroke-opacity="0.22" />
      <g v-for="row in 8" :key="`checkers-row-${row}`">
        <g v-for="col in 8" :key="`checkers-${row}-${col}`">
          <rect
            :x="80 + (col - 1) * 15"
            :y="13 + (row - 1) * 15"
            width="15"
            height="15"
            :fill="(row + col) % 2 === 0 ? '#d98b72' : '#1b251d'"
            :opacity="(row + col) % 2 === 0 ? 0.16 : 0.32"
          />
          <circle
            v-if="(row + col) % 2 === 0 && (row <= 3 || row >= 6)"
            :cx="87.5 + (col - 1) * 15"
            :cy="20.5 + (row - 1) * 15"
            r="5.4"
            :fill="row <= 3 ? '#e2a18c' : '#2d3c31'"
            :stroke="row >= 6 ? '#d98b72' : 'none'"
            stroke-opacity="0.5"
          />
        </g>
      </g>
      <circle cx="238" cy="32" r="2.5" fill="#d98b72" opacity="0.55" />
      <text x="238" y="115" fill="#d98b72" opacity="0.42" font-size="8" font-family="monospace">8×8</text>
    </template>

    <template v-else-if="id === 'solitaire'">
      <circle cx="145" cy="75" r="62" fill="#c8a6dd" opacity="0.05" />
      <g v-for="col in 7" :key="`solitaire-col-${col}`">
        <rect
          :x="48 + (col - 1) * 25"
          y="84"
          width="21"
          height="31"
          rx="3"
          fill="#c8a6dd"
          opacity="0.05"
          stroke="#c8a6dd"
          stroke-opacity="0.22"
        />
        <rect
          v-if="col !== 2 && col !== 6"
          :x="48 + (col - 1) * 25"
          :y="76 + (col % 3) * 3"
          width="21"
          height="31"
          rx="3"
          fill="#20231f"
          stroke="#c8a6dd"
          stroke-opacity="0.3"
        />
        <text
          v-if="col !== 2 && col !== 6"
          :x="58.5 + (col - 1) * 25"
          :y="93 + (col % 3) * 3"
          fill="#c8a6dd"
          opacity="0.6"
          font-size="8"
          text-anchor="middle"
          font-family="serif"
        >{{ ['A', 'K', 'Q', 'J', '9', '7', '5'][col - 1] }}</text>
      </g>
      <g v-for="slot in 4" :key="`solitaire-foundation-${slot}`">
        <rect :x="101 + (slot - 1) * 23" y="19" width="20" height="28" rx="3" fill="#c8a6dd" opacity="0.05" stroke="#c8a6dd" stroke-opacity="0.25" />
        <text :x="111 + (slot - 1) * 23" y="37" fill="#c8a6dd" opacity="0.5" font-size="10" text-anchor="middle" font-family="serif">♠</text>
      </g>
      <circle cx="238" cy="32" r="2.5" fill="#c8a6dd" opacity="0.55" />
      <text x="238" y="115" fill="#c8a6dd" opacity="0.42" font-size="8" font-family="monospace">52→4</text>
    </template>

    <template v-else-if="id === 'jigsaw'">
      <circle cx="145" cy="75" r="62" fill="#e6b27c" opacity="0.05" />
      <g v-for="row in 3" :key="`jigsaw-row-${row}`">
        <g v-for="col in 3" :key="`jigsaw-${row}-${col}`">
          <rect
            v-if="!(row === 3 && col === 2)"
            :x="80 + (col - 1) * 38"
            :y="10 + (row - 1) * 38"
            width="36"
            height="36"
            rx="4"
            :fill="row === 1 ? '#8ba477' : row === 2 ? '#b9825a' : '#d8a76f'"
            :opacity="0.3 + (col % 3) * 0.05"
            stroke="#e6b27c"
            stroke-opacity="0.28"
          />
          <circle
            v-if="!(row === 3 && col === 2)"
            :cx="80 + (col - 1) * 38 + (col % 2 ? 36 : 0)"
            :cy="28 + (row - 1) * 38"
            r="4.5"
            :fill="row === 1 ? '#8ba477' : row === 2 ? '#b9825a' : '#d8a76f'"
            :opacity="0.3 + (col % 3) * 0.05"
          />
        </g>
      </g>
      <rect x="156" y="86" width="36" height="36" rx="4" fill="#e6b27c" opacity="0.1" stroke="#e6b27c" stroke-dasharray="4 3" stroke-opacity="0.45" />
      <g transform="rotate(9 244 108)">
        <rect x="226" y="88" width="30" height="30" rx="4" fill="#b9825a" opacity="0.45" stroke="#e6b27c" stroke-opacity="0.4" />
        <circle cx="256" cy="103" r="4" fill="#b9825a" opacity="0.45" />
      </g>
      <circle cx="238" cy="32" r="2.5" fill="#e6b27c" opacity="0.55" />
      <text x="238" y="132" fill="#e6b27c" opacity="0.42" font-size="8" font-family="monospace">3×3</text>
    </template>
    <template v-else-if="id === 'tank'">
      <rect x="32" y="18" width="216" height="132" rx="8" fill="#0e2117" opacity="0.65" stroke="#8fd694" stroke-opacity="0.18" />
      <g fill="#8b5b3e" opacity="0.55">
        <rect x="58" y="92" width="42" height="16" rx="2" />
        <rect x="180" y="92" width="42" height="16" rx="2" />
        <rect x="108" y="116" width="58" height="12" rx="2" />
      </g>
      <g fill="#58625b" opacity="0.6">
        <rect x="128" y="84" width="20" height="20" rx="2" />
        <rect x="108" y="48" width="60" height="10" rx="2" />
      </g>
      <g>
        <rect x="66" y="62" width="34" height="24" rx="4" fill="#8fd694" opacity="0.75" />
        <rect x="75" y="49" width="16" height="16" rx="4" fill="#b9f0c8" opacity="0.8" />
        <rect x="82" y="36" width="4" height="16" rx="2" fill="#8fd694" opacity="0.8" />
      </g>
      <g>
        <rect x="162" y="38" width="32" height="22" rx="4" fill="#d46d62" opacity="0.72" />
        <rect x="170" y="26" width="16" height="15" rx="4" fill="#f0a08e" opacity="0.8" />
        <rect x="177" y="16" width="4" height="14" rx="2" fill="#d46d62" opacity="0.8" />
      </g>
      <circle cx="100" cy="94" r="2.5" fill="#f0d58a" />
      <circle cx="176" cy="76" r="2.5" fill="#ef9b88" />
      <rect x="118" y="134" width="44" height="12" rx="2" fill="#d8b96f" opacity="0.72" />
      <text x="178" y="30" fill="#8fd694" opacity="0.42" font-size="8" font-family="monospace">3 LEVELS</text>
    </template>
    <template v-else-if="id === 'rungun'">
      <rect x="24" y="18" width="232" height="128" rx="8" fill="#14251d" opacity="0.7" stroke="#e2b96f" stroke-opacity="0.18" />
      <rect x="24" y="112" width="232" height="34" fill="#1b3a2a" opacity="0.8" />
      <g fill="#3f5847">
        <rect x="62" y="88" width="50" height="7" rx="2" />
        <rect x="158" y="70" width="54" height="7" rx="2" />
        <rect x="112" y="48" width="44" height="6" rx="2" />
      </g>
      <g>
        <rect x="76" y="68" width="10" height="24" rx="2" fill="#c8e8b9" opacity="0.85" />
        <rect x="77" y="58" width="8" height="9" rx="2" fill="#f2d19b" opacity="0.9" />
        <rect x="87" y="70" width="12" height="3" rx="1.5" fill="#d7f0c5" opacity="0.9" />
      </g>
      <g fill="#e08f78" opacity="0.85">
        <rect x="184" y="80" width="10" height="23" rx="2" />
        <rect x="185" y="70" width="8" height="9" rx="2" fill="#f5c6a8" />
      </g>
      <g fill="#f4d380">
        <circle cx="104" cy="70" r="2.4" />
        <circle cx="118" cy="64" r="2.2" opacity="0.75" />
        <circle cx="132" cy="58" r="2" opacity="0.55" />
      </g>
      <g fill="#ff9b83">
        <circle cx="170" cy="84" r="2.2" />
        <circle cx="154" cy="92" r="2" opacity="0.8" />
      </g>
      <text x="164" y="34" fill="#e2b96f" opacity="0.42" font-size="8" font-family="monospace">RUN &amp; GUN</text>
    </template>
    <template v-else-if="id === 'pong'">
      <rect x="24" y="24" width="232" height="120" rx="8" fill="#08130d" opacity="0.85" stroke="#f0e2b5" stroke-opacity="0.18" />
      <line x1="140" y1="28" x2="140" y2="140" stroke="#8fd694" stroke-opacity="0.25" stroke-dasharray="6 8" />
      <rect x="46" y="56" width="8" height="52" rx="3" fill="#8fd694" opacity="0.8" />
      <rect x="226" y="44" width="8" height="52" rx="3" fill="#e2b96f" opacity="0.8" />
      <circle cx="164" cy="78" r="9" fill="#f0e2b5" opacity="0.9" />
      <circle cx="164" cy="78" r="17" fill="none" stroke="#f0e2b5" stroke-opacity="0.2" />
      <text x="92" y="50" fill="#f0e2b5" opacity="0.5" font-size="20" font-family="monospace">3</text>
      <text x="170" y="50" fill="#f0e2b5" opacity="0.5" font-size="20" font-family="monospace">5</text>
      <text x="206" y="134" fill="#f0e2b5" opacity="0.4" font-size="8" font-family="monospace">FIRST TO 7</text>
    </template>
  </svg>
</template>

<style scoped>
.art-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}

text {
  user-select: none;
}
</style>
