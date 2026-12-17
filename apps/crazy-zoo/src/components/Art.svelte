<!-- One sprite sheet per game, shared by grid, menus and legend. -->
<svg
	aria-hidden="true"
	width="0"
	height="0"
	style="position:absolute"
	xmlns="http://www.w3.org/2000/svg"
>
	<defs>
		<linearGradient id="red" x2="0.3" y2="1"
			><stop stop-color="#ff9981" /><stop offset=".37" stop-color="#ff4132" /><stop
				offset=".8"
				stop-color="#dd1231"
			/><stop offset="1" stop-color="#9f1131" /></linearGradient
		>
		<linearGradient id="gold" x2="0.2" y2="1"
			><stop stop-color="#fffdd5" /><stop offset=".28" stop-color="#ffec59" /><stop
				offset=".8"
				stop-color="#ffb015"
			/><stop offset="1" stop-color="#e6720b" /></linearGradient
		>
		<linearGradient id="lime" x2="0.3" y2="1"
			><stop stop-color="#eaff77" /><stop offset=".6" stop-color="#8ad828" /><stop
				offset="1"
				stop-color="#21a55a"
			/></linearGradient
		>
		<linearGradient id="blue" x2="0.2" y2="1"
			><stop stop-color="#a9ffff" /><stop offset=".52" stop-color="#22c5ea" /><stop
				offset="1"
				stop-color="#166ac7"
			/></linearGradient
		>
		<linearGradient id="pink" x2="0" y2="1"
			><stop stop-color="#fff0fc" /><stop offset=".35" stop-color="#ff87fc" /><stop
				offset="1"
				stop-color="#973de3"
			/></linearGradient
		>
		<symbol id="redApple" viewBox="0 0 64 64">
			<path d="M32 22Q29 9 23 7" fill="none" stroke="#7e411f" stroke-width="6" />
			<path
				d="M32 16Q32 0 52 4Q48 19 32 16"
				fill="url(#lime)"
				stroke="#214323"
				stroke-width="1.5"
			/>
			<path
				d="M31 19C13 10 3 26 10 45Q18 64 31 58Q48 64 55 42C61 23 49 12 31 19Z"
				fill="url(#red)"
				stroke="#7a1830"
				stroke-width="2"
			/>
			<path d="M14 37Q14 21 27 23Q20 25 19 34Z" fill="#ffdad0" /><path
				d="M28 20q4 4 11-1"
				fill="none"
				stroke="#b72329"
				stroke-width="2"
			/>
			<ellipse cx="22" cy="25" rx="4" ry="2" fill="white" transform="rotate(-30 22 25)" />
		</symbol>
		<symbol id="banana" viewBox="0 0 64 64">
			<path
				d="M6 38Q43 48 43 12L40 6L48 4L51 13C70 59 20 68 6 46Z"
				fill="url(#gold)"
				stroke="#854318"
				stroke-width="2.5"
			/>
			<path d="M10 44Q46 56 50 19Q54 59 13 51Z" fill="#ffec68" />
			<path
				d="M7 32Q39 40 43 12L45 14Q46 53 7 42L4 36Z"
				fill="url(#gold)"
				stroke="#b06713"
				stroke-width="2"
			/>
			<path d="M9 35Q33 41 40 23Q34 43 11 39" fill="#fffec0" />
			<path d="M40 6L48 4M6 34L8 40M8 44L10 48" stroke="#77381f" stroke-width="4" />
		</symbol>
		<symbol id="watermelon" viewBox="0 0 64 64">
			<g transform="rotate(22 32 32)"
				><path
					d="M4 20L60 15Q65 52 33 55Q4 56 4 20"
					fill="url(#lime)"
					stroke="#145332"
					stroke-width="2"
				/>
				<path d="M5 19L59 14Q59 45 34 48Q9 49 5 19" fill="#fff7a4" />
				<path d="M5 18L59 13Q58 39 34 43Q13 45 5 18" fill="url(#red)" />
				<path d="M7 18Q24 11 55 10L59 13L5 19Z" fill="#ff9683" />
				<path
					d="M20 24l2 3M43 22l-1 4M31 31v4M51 18l-1 2M29 22l.5 1"
					stroke="#4d182f"
					stroke-width="3.5"
					stroke-linecap="round"
				/></g
			>
		</symbol>
		<symbol id="birdSeeds" viewBox="0 0 64 64">
			<path
				d="M22 25L14 10L27 12L34 5L39 13L50 9L42 25Q65 53 45 57Q31 61 15 56Q2 49 22 25"
				fill="url(#pink)"
				stroke="#642a84"
				stroke-width="2.5"
			/>
			<path d="M20 23Q33 27 44 22" fill="none" stroke="#ffcf54" stroke-width="5" />
			<path d="M31 51Q13 43 23 33Q33 33 31 51M34 51Q31 34 44 32Q50 44 34 51" fill="#fff5a6" />
			<path d="M29 48l-4-9M36 47l6-10" stroke="#d57a37" stroke-width="2.5" />
		</symbol>
		<symbol id="safariHat" viewBox="0 0 64 64">
			<g transform="rotate(-12 32 32)">
				<ellipse
					cx="32"
					cy="42"
					rx="29"
					ry="10"
					stroke="#794222"
					stroke-width="3"
					fill="url(#gold)"
				/>
				<path
					d="M12 41Q10 10 31 12Q51 9 52 41Q30 49 12 41"
					fill="#ffdc8a"
					stroke="#93541d"
					stroke-width="2"
				/>
				<path d="M12 32Q30 37 52 32L52 41Q32 47 12 41Z" fill="#ae4730" />
				<path d="M17 29Q17 17 30 16L26 30" fill="#fff1ba" /><path
					d="M44 30Q44 19 36 15Q47 15 49 29"
					fill="#eda643"
				/>
				<rect
					x="28"
					y="35"
					width="10"
					height="8"
					fill="#773026"
					stroke="#ffcb42"
					stroke-width="2.5"
				/>
			</g></symbol
		>
		<symbol id="binoculars" viewBox="0 0 64 64">
			<g transform="rotate(13 32 32)" stroke="#18234c" stroke-width="2">
				<path d="M4 40L11 14Q17 6 27 12L28 21H36L37 12Q47 6 53 14L60 40Z" fill="url(#blue)" />
				<path d="M12 17l14 1M38 18l14-1" stroke="#fff478" stroke-width="4" />
				{#each [17, 47] as x}<circle cx={x} cy="41" r="14" fill="#2c5098" /><circle
						cx={x}
						cy="41"
						r="10"
						fill="url(#blue)"
						stroke="#abffff"
					/><circle cx={x - 3} cy="37" r="3" fill="white" stroke="none" />{/each}
				<circle cx="32" cy="30" r="6" fill="url(#gold)" />
			</g></symbol
		>
		<symbol id="zooMap" viewBox="0 0 64 64">
			<path
				d="M8 14L26 9L39 15L56 8L60 48L42 55L24 48L4 55Z"
				fill="#fff4b1"
				stroke="#c07832"
				stroke-width="3"
			/>
			<path d="M26 10L39 16L42 54L24 47Z" fill="#f3c26a" />
			<path d="M10 29L21 23L28 29L27 39L14 47L9 42ZM40 19L54 13L55 29L43 32Z" fill="url(#lime)" />
			<path
				d="M13 40Q26 20 33 35T47 35"
				fill="none"
				stroke="#ab512a"
				stroke-width="3"
				stroke-dasharray="4"
			/>
			<path d="M40 32L53 42M51 30L42 44" stroke="#e83731" stroke-width="5" />
		</symbol>
		<symbol id="paw" viewBox="0 0 64 64">
			<path d="M14 43Q32 12 50 43Q59 58 40 55Q32 52 24 55Q5 58 14 43" />
			{#each [10, 24, 40, 54] as x, i}<ellipse
					cx={x}
					cy={i === 0 || i === 3 ? 27 : 16}
					rx="6"
					ry="9"
					transform={'rotate(' + (i * 18 - 27) + ' ' + x + ' 23)'}
				/>{/each}
		</symbol>
		<symbol id="zooTicket" viewBox="0 0 64 64">
			<g transform="rotate(-29 32 32)">
				<path
					d="M5 15H59V26Q50 32 59 38V49H5V38Q14 32 5 26Z"
					fill="url(#gold)"
					stroke="#a54721"
					stroke-width="2"
				/>
				<rect x="14" y="19" width="36" height="26" rx="3" fill="#f8652b" /><use
					href="#paw"
					x="19"
					y="19"
					width="26"
					height="26"
					fill="#fff9ac"
				/></g
			></symbol
		>
		<symbol id="gate" viewBox="0 0 64 64"
			><path
				d="M9 56V15Q32-4 55 15V56H43V26H21V56Z"
				fill="url(#gold)"
				stroke="#923529"
				stroke-width="3"
			/><path d="M6 20H58M6 54H25M39 54H58" stroke="#ffdf68" stroke-width="6" /></symbol
		>
		<symbol id="gem" viewBox="0 0 64 64"
			><path
				d="M3 25L16 10H48L61 25L32 57Z"
				fill="url(#blue)"
				stroke="#b7fcff"
				stroke-width="3"
			/><path
				d="M3 25H61M16 10L32 57L48 10M21 25L32 10L43 25"
				stroke="#88ffff"
				stroke-width="3"
				fill="none"
			/></symbol
		>
		<symbol id="boost" viewBox="0 0 64 64"
			><path
				d="M31 4H53L38 25H55L19 61L26 36H10Z"
				fill="url(#gold)"
				stroke="#fff48c"
				stroke-linejoin="round"
				stroke-width="2"
			/></symbol
		>
		<symbol id="heart" viewBox="0 0 64 64"
			><path
				d="M32 56L5 30L7 15L18 8L32 16L46 8L57 15L59 30Z"
				fill="url(#red)"
				stroke="#ffac94"
				stroke-width="3"
			/><path
				d="M5 30L32 16L59 30H5L32 56L22 30M42 30L32 56"
				fill="none"
				stroke="#ff847f"
				stroke-width="2"
			/></symbol
		>
		<symbol id="mystery" viewBox="0 0 64 64"
			><path
				d="M32 3L59 18V46L32 61L5 46V18Z"
				fill="url(#pink)"
				stroke="#ffe0ff"
				stroke-width="2"
			/><text x="32" y="47" fill="white" text-anchor="middle" font-weight="1000" font-size="44"
				>?</text
			></symbol
		>
		<symbol id="coin" viewBox="0 0 64 64"
			><circle cx="32" cy="32" r="29" fill="url(#gold)" stroke="#bd5810" stroke-width="2" /><circle
				cx="32"
				cy="32"
				r="23"
				fill="none"
				stroke="#df8818"
				stroke-width="3"
			/></symbol
		>
	</defs>
</svg>
