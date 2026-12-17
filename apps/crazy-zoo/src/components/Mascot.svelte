<svg viewBox="0 0 320 305" aria-hidden="true">
	<defs>
		<linearGradient id="fur" x2="0" y2="1"
			><stop stop-color="#564971" /><stop offset="1" stop-color="#201e3c" /></linearGradient
		>
		<linearGradient id="skin" x2=".1" y2="1"
			><stop stop-color="#ffa955" /><stop offset="1" stop-color="#db6338" /></linearGradient
		>
		<path id="ear" d="M80 112Q33 74 28 120Q25 157 74 161Z" />
		<path id="eye" d="M104 116Q117 91 150 126Q145 156 120 150Q100 147 104 116" />
		<g id="greens">
			<path
				d="M170 287Q90 208 11 222Q36 263 80 265L41 275Q112 303 170 287"
				fill="#14834d"
				stroke="#084833"
				stroke-width="4"
			/>
			<path d="M169 288Q111 249 22 230L124 269Z" fill="#72ca44" />
			<path
				d="M120 275Q98 205 51 203L69 232L51 227Q67 261 120 275"
				fill="#83d531"
				stroke="#12472b"
				stroke-width="3"
			/>
		</g>
	</defs>
	<g stroke="#191937" stroke-width="7" stroke-linejoin="round" fill="url(#fur)">
		<path d="M20 251Q14 172 98 151H224Q297 171 300 255Q158 316 20 251" />
		<use href="#ear" /><use href="#ear" transform="translate(322) scale(-1 1)" />
		<path
			d="M62 112Q55 64 108 45L85 41Q110 18 143 26L132 9Q169 4 185 29L215 18L207 39Q264 53 261 120L277 153L259 150L275 182L244 184Q235 241 166 248Q86 243 78 187L47 182L62 157L45 159Z"
		/>
	</g>
	<path
		d="M76 97Q117 56 160 75Q216 57 249 104Q240 64 197 56L201 40L177 49Q163 26 148 25L158 43L118 41L130 52Q80 66 76 97"
		fill="#817099"
	/>
	<path
		d="M92 154C62 80 127 72 163 106C200 71 263 85 231 153C276 222 201 262 162 253C117 261 53 214 92 154"
		fill="url(#skin)"
		stroke="#191937"
		stroke-width="6"
	/>
	<g fill="#fffdf3" stroke="#301e2f" stroke-width="5"
		><use href="#eye" /><use href="#eye" transform="translate(327) scale(-1 1)" /></g
	>
	{#each [134, 200] as x}
		<ellipse cx={x} cy="132" rx="11" ry="15" fill="#2c1e39" /><circle
			cx={x + 2}
			cy="126"
			r="4"
			fill="white"
		/>
	{/each}
	<path
		d="M90 105Q112 71 155 116L151 126Q105 98 90 105M173 116Q210 73 238 103Q214 99 176 126"
		fill="#201a33"
	/>
	<ellipse cx="164" cy="191" rx="80" ry="56" fill="#ffb864" />
	<path
		d="M127 153Q125 136 162 137Q202 135 201 155Q202 170 162 175Q124 171 127 153"
		fill="#82382d"
	/>
	<ellipse
		cx="150"
		cy="155"
		rx="7"
		ry="10"
		transform="rotate(-35 150 155)"
		fill="#341932"
	/><ellipse cx="178" cy="155" rx="7" ry="10" transform="rotate(35 178 155)" fill="#341932" />
	<path
		d="M105 179Q157 199 224 173Q211 229 166 233Q126 235 105 179"
		fill="#581831"
		stroke="#39192c"
		stroke-width="5"
	/>
	<path d="M111 184Q168 201 217 179L211 193Q174 217 121 201Z" fill="#fffcdf" />
	<path d="M145 226Q163 211 186 225Q167 234 145 226" fill="#ff6262" />
	<use href="#greens" /><use href="#greens" transform="translate(320) scale(-1 1)" />
	{#each [68, 224] as x}
		<g transform={'translate(' + x + ' 250)'} stroke="#271e35" stroke-width="4" fill="url(#skin)">
			<rect x="-7" y="-19" rx="11" width="21" height="33" /><rect
				x="10"
				y="-23"
				rx="11"
				width="23"
				height="41"
			/><rect x="30" y="-18" rx="11" width="21" height="32" />
		</g>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		filter: drop-shadow(0 6px 3px #011b20aa);
	}
</style>
