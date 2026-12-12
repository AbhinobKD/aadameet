/**
 * Landing-screen particle globe (the original index.js, unchanged in behaviour) wrapped as a module with
 * start()/stop(), so the animation only burns CPU/battery while the welcome screen is actually visible.
 */
export function createLandingAnimation(root) {
        let running = false;
        let rafId = null;
        const canvas = root.querySelector('#vectorCanvas');
        const ctx = canvas.getContext('2d');
        const statusText = root.querySelector('#statusText');

        const logicalSize = 320;
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = logicalSize * dpr;
        canvas.height = logicalSize * dpr;
        ctx.scale(dpr, dpr);

        let timeOffset = 0;
        let particles = [];
        let globeAngle = 0;
        let globeRotationStart = 0;
        let globeFormationStart = 0;
        const globeRadius = 136;
        const GLOBE_PERSPECTIVE = 0.32; // how much near/far points bulge/recede — 0 = flat orthographic
        const GLOBE_DURATION = 4000; // ms — must match the 'globe' step's duration below; one full 360° happens over this span
        const GLOBE_FORMATION_MS = 1100; // how long the cinematic "gather into a globe" ease-in lasts
        // Rotation offset (radians) so the view starts centered on India rather than the sphere's raw seam
        const GLOBE_START_LON_OFFSET = 168 * Math.PI / 180;

        // --- AMBIENT FLOATING PARTICLES (purely decorative, only visible during the globe phase) ---
        const ambientParticles = [];
        const AMBIENT_COUNT = 22;
        for (let i = 0; i < AMBIENT_COUNT; i++) {
            ambientParticles.push({
                angle: Math.random() * Math.PI * 2,
                speed: (0.002 + Math.random() * 0.004) * (Math.random() < 0.5 ? 1 : -1),
                radius: globeRadius + 18 + Math.random() * 45,
                vOffset: (Math.random() - 0.5) * 1.6,
                size: 0.6 + Math.random() * 1.3,
                twinklePhase: Math.random() * Math.PI * 2,
                opacityBase: 0.15 + Math.random() * 0.35
            });
        }
        let ambientVisibility = 0;

        // Canvas drawing isn't reachable by CSS, so mirror the theme's dash color here
        let particleColor = '255, 255, 255';
        function syncParticleColorFromTheme() {
            const val = getComputedStyle(root).getPropertyValue('--particle-color').trim();
            if (val) particleColor = val;
        }
        syncParticleColorFromTheme();

        // --- WORLD LAND/OCEAN MASK ---
        // A coarse (5°) equirectangular land mask, bit-packed as hex. Rasterized offline from
        // Natural Earth 110m land polygons (via the world-atlas dataset). 72 lon cells x 36 lat cells.
        const LAND_STEP = 1;
        const LAND_LON_STEPS = 360;
        const LAND_MASK_HEX = "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001fe00000000000000000000000000000000000000000000000000000000000000000000000000003ffffc0006fffffc0000000000000000000000000000000000000000000000000000000000000000000000003fffffa1fffffffffe9f000000000000000004000000000000000000000000000000000000000000000000000fe00ffe7fffffffffffe0000000000000002c0180000000f800000000000000000000000000000000000000000fffffe01fffffffffff80000001aefc00000000000000007f0000000000000000000000000000000000001e1f39e7ff0ffffffffffffe00000001dec0000000000000000000f800000000000000000000000000000000011c200e4cdc023ffffffffffe000000003c500000000000000000001c000000000000000000000000000000001a0219cfabf801fffffffffffc0000000000000000000007800000003ff800000000000000000000000000000000ffc0fcfbf000003fffffffff80000000000000000003e0000003fffffc000007da000000000000000000000020300020080000000fffffffff8000000000000000000e0000001fffffe8000000000000000000000000000000ff8063cf8cfe00000fffffffee00000000000000000038000187fffffe3be1d000e00000000000000000000001fbfee3f43de3800007ffffffec00000000000000000060007947fffffffffff8007c000000003fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff00000ff2000000000ff80f1fffff00037ffffe8800000000001be000000001fbfefffffffffffffffffff0000000007fffff817d61fff82b8185ff00037ffffff00000000005fff0000000f0fbfffffffffffffffffffffff1fc3ffffffffffffffffffffffffffffffffffffffffffffffff800003f3fa100804000000000000000000000000007fffffffffffffffffffffffffffffffffffffffffffffff00000077000000c00000000000000000000000000007fffffffffffffffffffffffffffffffffffffffffffff80000607000000300000000000000000000000000070ffffffffffffffffffffffffffffffffffffffffffffff003801f0000000000000000000000000000000000003001ffffffffffffffffff3c31fe0007ff00003fc000001ff8ffe7ffffffffffffffffffffffffffffffffff800c01fffffffffffffffff830006e0007fe00000c000000dff3ffffffffffffffffffffffffffffffffffffffe0001fffffffffffffffffe00c20190003fc000000000003ffc7ffffffffffffffffffffffffffffffffffe7ffa0003fffffffffffffffffc0003f000001fc000000000007ff83fffffffffffffffffffffffffffffffff8cff800001fff73ffffffffffff80003fc0000030000000000207ffc3d7ffffffffffffffffffffffffffffffe03f60000003fc000fffffffffff80003fc1000000000000000007dfc06ffffffffffffffffffffffffffffffae0e0000000001d0001ffffffffffe0003ff78000000000000018039f82fffffffffffffffffffffffffffff80001c000000000170000ffffffffffe0001fffc00000000000007c000fa2fffffffffffffffffffffffffffff00007e000000000c000002fffffffffff001fffc00000000000001800e787ffffffffffffffffffffffffffffc0000fe0000000000000002fffffffffffc01ffff00000000000001c00f407ffffffffffffffffffffffffffff00000fc00000001000000003fffffffffffcfffffc000000000000ee0044efffffffffffffffffffffffffffff80000f800000000000000013fffffffffffc7fffff000000000003c7017ffffffffffffffffffffffffffffffff8000f000000000000000008fffffffffffc7fffff000000000003cfc7fffffffffffffffffffffffffffffffffa000c000000000000000000fffffffffffffffffe8000000000000f8ffffffffffffffffffffffffffffffffffa000c0000000000000000009ffffffffffffffff1000000000000103ffffffffffffffffffffffffffffffffff300000000000000000000006ffffffffffffff8c340000000000002fffffffffffffffffffffffffffffffffff300000000000000000000000fffffffffffffef03e000000000001ffffffffffffffffffffffffffffffffffff200000000000000000000000bfffffffffffffe00a0000000000003ffffffffffffffffffffffffffffffffffe200000000000000000000000ffffffffffffffe9000000000000003fffffffef3ff87ffffffffffffffffffffc100000000000000000000000fffffffffffffffe000000000000001fffbfffc63ff07ffffffffffffffffffff8000000000000000000000000ffffffffffffff30000000000000001fff1fff803fe3fffffffffffffffffffff0200000000000000000000000fffffffffffffc000000000000000e3fe3c7ff800ff1ffffffffffffffffffffe0780000000000000000000000fffffffffffff8000000000000001ffe05c3ff0003f07ffffffffffffffffffe00200000000000000000000000fffffffffffff8000000000000001ffc0071ff0f07f83ffffffffffffffffffc00000000000000000000000000ffffffffffffc0000000000000001ff80c1df07ffffc7ffffffffffffffffbf800c00000000000000000000000ffffffffffffc0000000000000001ff20c08e1fffff87fffffffffffffffe67000c000000000000000000000007fffffffffff80000000000100001ff0000873fffff83fffffffffffffffc07000c000000000000000000000003fffffffffff00000000000000001fe0006021fffff83fffffffffffffffec18018000000000000000000000003fffffffffff00000000000000000207fe00006cfffffffffffffffffffff8180f8000000000000000000000001fffffffffff0000000000000000021ffe000000fffffffffffffffffffff0383f0000000000000000000000001ffffffffffe000000000000000007fffc000000fffffffffffffffffffff021d800000000000000000000000003fffffffff800000000000000000ffffe000001fffffffffffffffffffff823c000000000000000000000000001ffffffffe000000000000000001fffffe0e001fffffffffffffffffffff8010000000000000000000000000001bfffffffe000000000000000003ffffff0fe03fffffffffffffffffffff80200000000000000000000000000009fffffffe000000000000000003ffffffefffffffffffffffffffffffff80000000000000000000000000000006ffff8406000000000000000003ffffffffff7fff1fffffffffffffffffc0000000000000000000000000000002fffe0006000000000000000007ffffffffffffff1fffffffffffffffffc00000000000000000000000000000077ffe000700000000000000001fffffffffffcfff87ffffffffffffffff800000000000000000000000000000019ffe000300000000000000003fffffffffffcfffc07fffffffffffffff000000000000000000000000000000009ffe000100000000000000007fffffffffffe7ffc01fdfffffffffffff000000000000000000000000000000008ffc000000000000000000007fffffffffffe7ffe1801ffffffffffffc4000000000000000000000000000000027fc00000000000000000000fffffffffffff1ffffe00ffffffffffff88000000000000000000000000000000003fc000bc000000000000000fffffffffffff1fffff003ffffffffffc08000000000000000000000000000000001fc01006000000000000001fffffffffffff9ffffe0037ffe0ffff2000000000000000000000000000000000003fe03801800000000000000fffffffffffff8ffffe0007ffe07ffe2000000000000000000000008000000000001ff078001c0000000000000fffffffffffff87fffc0007ff803ffc6000000000000000000000000000000000000ff970003f0000000000000fffffffffffffc7fff80007ff003ffc40000000000000000000000000000000000001fff000000000000000000fffffffffffffe3ffe00007fe001ffe000c00000000000000000000000000000000007ff000000000000000000fffffffffffffe1ff800007fc0033ff000c000000000000000000000000000000000001ff00000000000000001ffffffffffffff1ff000003f00003ff8008000000000000000000000000000000000000ff80000000000000001ffffffffffffff9f8000003f00003ff800c0000000000000000000000000000000000001f00000000000000001ffffffffffffffde0000001f000037f800b0000000000000000000000000000000000000700000000000000001ffffffffffffffe00400001f000013f800080000000000000000000000000000000000003001200000000000007fffffffffffffe02000000f000011f8002c000000000000000000000000000000000000380f7c8000000000007ffffffffffffff7e000000f000020e001000000000000000000000000000000000000000c8f7fe000000000003fffffffffffffffe000000e8000204002040000000000000000000000000000000000000f3ffff000000000001fffffffffffffffc000000480003000001c000000000000000000000000000000000000013ffff800000000000fffffffffffffffc0000000c0001000000e000000000000000000000000000000000000001ffffc000000000007ffefffffffffff80000000c0000c000c0c000000000000000000000000000000000000001fffffe00000000003ff07ffffffffff8000000000010e001e00000000000000000000000000000000000000001ffffff0000000000080027fffffffff000000000000c6003e00000000000000000000000000000000000000001ffffff8000000000000003ffffffffe00000000000066007800000000000000000000000000000000000000003ffffff8000000000000003ffffffffc0000000000003301fc00800000000000000000000000000000000000007ffffffc000000000000003ffffffff00000000000001d07fc0080000000000000000000000000000000000000fffffff8000000000000007fffffffe00000000000001e07fc7080000000000000000000000000000000000000ffffffff000000000000007fffffffc00000000000000e87fc0128000000000000000000000000000000000001ffffffeee00000000000007fffffffc00000000000000703f9c10c000000000000000000000000000000000001fffffffde00000000000003fffffff8000000000000007e3f9c000f80000000000000000000000000000000001ffffffffff8000000000001fffffff0000000000000003c0114227ff0000000000000000000000000000000001ffffffffffc000000000000ffffffe0000000000000001c0000000ff8000000000000000000000000000000001fffffffffff800000000000ffffffe0000000000000000c00100023fcb00000000000000000000000000000000fffffffffff800000000000ffffffe0000000000000000380000021ff010000000000000000000000000000000fffffffffff8000000000007fffffe00000000000000001f8000103fe0000000000000000000000000000000007ffffffffff8000000000007fffffe0000000000000000001fb2000e30000000000000000000000000000000003ffffffffff0000000000007ffffff000000000000000000010800001a000000000000000000000000000000003ffffffffff0000000000003ffffff0000000000000000000000000002000000000000000000000000000000001fffffffffe0000000000003ffffff0000000000000000000000280200400000000000000000000000000000001fffffffffc0000000000007ffffff80400000000000000000001f8200000000001000000000000000000000000fffffffff80000000000007ffffff80c00000000000000000003f0300000000000000000000000000000000000fffffffff8000000000000fffffff80c00000000000000000033f03800000000000000000000000000000000007ffffffff8000000000000fffffff83c000000000000000000fff078000000000000000000000000003ffffffffffffffff8000000000000fffffff0fc000000000000000001fffd78000010010000000200000000000000000007fffffff8000000000000ffffffc0f8000000000000000003ffff7c000000000000000000000000000000000003fffffff0000000000000ffffff80f8000000000000000003fffffc000000000000000000000000000000000003fffffff00000000000007ffffe00f8000000000000000007ffffff000000000000000000000000000000000003fffffff00000000000007ffffe00f804000000000000003fffffff800080000000000000000000000000000003ffffffe00000000000003ffffe01f00000000000000001ffffffff800040000000000000000000000000000003ffffffc00000000000003fffff01f00000000000000003ffffffffc00000000000000000000000000000000003fffffe000000000000003ffffe00f00000000000000003ffffffffe00000000000000000000000000000000007fffff8000000000000001ffffe00e00000000000000007fffffffff00000000000000000000000000000000007ffffe0000000000000001ffff800400000000000000003fffffffff80000000000000000000000000000000007ffffe0000000000000001ffff800000000000000000007fffffffff80000000000000000000000000000000007fffff0000000000000001ffff800000000000000000003fffffffffc0000000000000000000000000000000007ffffe0000000000000000ffff000000000000000000001fffffffffc0000000000000000000000000000000007ffffc00000000000000007ffe000000000000000000001fffffffff8000000000000000000000000000000000fffffc00000000000000007ffe000000000000000000001fffffffff8000000000000000000000000000000000fffff000000000000000003ffc000000000000000000000fffffffff80000000000000000000000000000000007ffff000000000000000003ff8000000000000000000000ffc03ffff0000000000000000000000000000000000fffbe000000000000000003fe0000000000000000000000ff001bffe0000000000000000000000000000000000fffdc000000000000000001000000000000000000000000e00017ffe0000000000000000000000000000000001fffe0000000000000000000000000000000000000000000000003ffc0000040000000000000000000000000001fffe0000000000000000000000000000000000000000000000000ffc0000020000000000000000000000000003fffe0000000000000000000000000000000000000000000000000ffc0000010000000000000000000000000003fffc0000000000000000000000000000000000000000000000000160000001c000000000000000000000000001ffc000000000000000000000000000000000000000000000000000000000038000000000000000000000000003ffc000000000000000000000000000000000000000000000000000000000018000000000000000000000000003fe00000000000000000000000000000000000000000000000000007000000d0000000000000000000000000001ff00000000000000000000000000000000000000000000000000007000001c0000000000000000000000000001fe0000000000000000000000000000000000000000000000000000200000380000000000000000000000000001fe0000000000000000000000000000000000000000000000000000000000e00000000000000000000000000007f80000000000000000000000000000000000000000000000000000000001e00000000000000000000000000007f80000000000000000000000000000000000000000000000000000000000c00000000000000000000000000003fc000000000000000000000000000000000000000000000000000000000000000000000000000000000000000bf80000000000000000000000000000000000000000000000000000000000000000000000000000000000000007f00000000000000000000000000000000004000000000000000000000000000000000000000000000000000007e00000000000000000000000000000000000000000000000000000000000000000000000000000000000000003e00c00000000000000000000000000000000000000000000000000000000000000000000000000000000000003e00000000000000000000000000000000000000000000000000000000000000000000000000000000000000002900000000000000000000000000000000000000000000000000000000000000000000000000000000000000000bc000000100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000000000000000000000000000000000000000000000000000000000000000000000000000000000000900000000000000000000000000000000000000000000000000000000000000000000000000000000000000000c0000000000000000000000000000000000000000800000000000000000000000000000000000000000000000300000000000000000000000000003f80000000000fe1e0063fc00000200000000000000000000000000000001c00000000000000000000000000027ff800001fffffffffffffff00000000000000000000000000000000000006800000000000000000000000007ffffffc01fffffffffffffffffe0000000000000000000000000000000001df80000000000000000000000060fffffff80fffffffffffffffffffff000000000000000000000000000000006fc00000000000000001cfe407fffffffff87fffffffffffffffffffffa0000000000000000000000000000001f7c000000000000efefffffffffffffffff1ffffffffffffffffffffffffe00000000000000000000007000001e7e000000000000fffffffffffffffffffe7ffffffffffffffffffffffff80000000000000004000000fffe1a5ffe00000000000fffffffffffffffffffffffffffffffffffffffffffffe0000000000000008807ec00fffffffffe00000000003ffffffffffffffffffffffffffffffffffffffffffffe80000000000001fffffffffffffffffff000000000017ffffffffffffffffffffffffffffffffffffffffffffc0000000000007ffffffffffffffffffc0000000001fffffffffffffffffffffffffffffffffffffffffffffffe0000000003f8ffffffffffffffffffc0000000003fffffffffffffffffffffffffffffffffffffffffffffffff3800000000ffffffffffffffffff3e0080003f00ffffffffffffffffffffffffffffffffffffffffffffffffffe00000007807ffffffffffffffffff0c00003f8003fffffffffffffffffffffffffffffffffffffffffffffff0000000000003ffffffffffffffffff003f03f8001ffffffffffffffffffffffffffffffffffffffffffffffff800000000607fffffffffffffffffffffe000003ffffffffffffffffffffffffffffffffffffffffffffffffff800000000001ffffffffffffffffffffff80fffffffffffffffffffffffffffffffffffffffffffffffffffffff8000001fd7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe0001ff00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";

        function isLandBit(index) {
            const byteIndex = index >> 3;
            const bitInByte = 7 - (index % 8);
            const byte = parseInt(LAND_MASK_HEX.substr(byteIndex * 2, 2), 16);
            return ((byte >> bitInByte) & 1) === 1;
        }

        // sx, sy, sz are a point on the unit sphere (see assignGlobeCoordinates)
        function isLandAtSphere(sx, sy, sz) {
            const latDeg = Math.asin(Math.max(-1, Math.min(1, sy))) * 180 / Math.PI;
            const lonDeg = Math.atan2(sz, sx) * 180 / Math.PI;
            const lat = Math.max(-89.999, Math.min(89.999, latDeg));
            const lon = ((lonDeg + 180) % 360 + 360) % 360 - 180;
            const latIdx = Math.floor((90 - lat) / LAND_STEP);
            const lonIdx = Math.floor((lon + 180) / LAND_STEP);
            return isLandBit(latIdx * LAND_LON_STEPS + lonIdx);
        }
        
        // --- CHIP DATA ---
        const chipIcons = [
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12,2A2,2 0 0,1 14,4A2,2 0 0,1 12,6A2,2 0 0,1 10,4A2,2 0 0,1 12,2M12.5,7H11.5A1.5,1.5 0 0,0 10,8.5V22H14V8.5A1.5,1.5 0 0,0 12.5,7Z" /></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12,2A7,7 0 0,1 19,9C19,11.38 17.81,13.47 16,14.74V17A1,1 0 0,1 15,18H9A1,1 0 0,1 8,17V14.74C6.19,13.47 5,11.38 5,9A7,7 0 0,1 12,2M9,21V20H15V21A1,1 0 0,1 14,22H10A1,1 0 0,1 9,21M12,4A5,5 0 0,0 7,9C7,11.05 8.23,12.81 10,13.58V16H14V13.58C15.77,12.81 17,11.05 17,9A5,5 0 0,0 12,4Z" /></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M6,18V6H8V18H6M18,18V6H20V18H18M14,18V6H16V18H14M10,18V6H12V18H10Z" /></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z" /></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z" /></svg>'
        ];

        const angles = [-Math.PI * 1.05, -Math.PI * 0.75, -Math.PI * 0.5, -Math.PI * 0.25, Math.PI * 0.05];
        const chipsData = chipIcons.map((icon, i) => ({
            icon,
            baseAngle: angles[i],
            currentAngle: angles[i],
            dist: 0,
            scale: 0,
            active: false,
            el: null
        }));

        function initChips() {
            const domContainer = root.querySelector('#chipsContainer');
            chipsData.forEach(chip => {
                const div = document.createElement('div');
                div.className = 'chip';
                div.innerHTML = chip.icon;
                domContainer.appendChild(div);
                chip.el = div;
            });
        }

        // --- PARTICLE CLASS ---
        class Particle {
            constructor(x, y) {
                this.ox = x; this.oy = y; 
                this.x = x;  this.y = y;  
                this.tx = x; this.ty = y; 
                this.active = true;
                this.opacity = 1;
                this.sx = 0; this.sy = 0; this.sz = 0;
                this.rz = 0;
                this.isLand = true;
                this.opacityOverride = null;
            }

            update() {
                if (currentRenderState === 'globe') {
                    // Rotation continuously moves the target, so a flat tight factor would make the
                    // logo-to-globe reassembly look like an instant snap. Ease gently at first (a real
                    // "gather into a globe" feel), then smoothly tighten so steady rotation doesn't lag.
                    const sinceFormation = performance.now() - globeFormationStart;
                    let factor;
                    if (sinceFormation >= GLOBE_FORMATION_MS) {
                        factor = 0.45;
                    } else {
                        const t = sinceFormation / GLOBE_FORMATION_MS;
                        const eased = t * t * (3 - 2 * t); // smoothstep, no jolt at the handoff
                        factor = 0.04 + (0.45 - 0.04) * eased;
                    }
                    this.x += (this.tx - this.x) * factor;
                    this.y += (this.ty - this.y) * factor;
                } else {
                    this.x += (this.tx - this.x) * 0.05;
                    this.y += (this.ty - this.y) * 0.05;
                }
                
                let targetOpacity = this.opacityOverride !== null ? this.opacityOverride : (this.active ? 0.9 : 0.0);
                this.opacity += (targetOpacity - this.opacity) * 0.1;
            }
        }

        // Draws every particle in a small number of batched fill() calls instead of one per dot:
        // dots are grouped into opacity buckets, one Path2D built per bucket, one fill per bucket.
        // Written as a flat loop with no per-particle allocation, since creating an object per
        // particle per frame (4500+ times, 60x/sec) was itself a source of GC-related jank.
        const RENDER_OPACITY_BUCKETS = 24;
        function renderParticles(animScale) {
            const bucketPaths = new Array(RENDER_OPACITY_BUCKETS).fill(null);
            const cx = logicalSize / 2;
            const cy = logicalSize / 2;
            const isGlobe = currentRenderState === 'globe';

            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                if (p.opacity < 0.05) continue;

                const scaledX = cx + (p.x - cx) * animScale;
                const scaledY = cy + (p.y - cy) * animScale;

                let radius;
                if (isGlobe) {
                    const baseR = p.isLand ? 1.55 : 1.0;
                    const depthScale = 0.6 + 0.6 * Math.max(0, p.rz);
                    radius = baseR * depthScale;
                } else {
                    radius = 1.3;
                }

                const bucketIdx = p.opacity >= 1 ? RENDER_OPACITY_BUCKETS - 1 : (p.opacity * RENDER_OPACITY_BUCKETS) | 0;
                let path = bucketPaths[bucketIdx];
                if (!path) {
                    path = new Path2D();
                    bucketPaths[bucketIdx] = path;
                }
                path.moveTo(scaledX + radius, scaledY);
                path.arc(scaledX, scaledY, radius, 0, Math.PI * 2);
            }

            for (let b = 0; b < RENDER_OPACITY_BUCKETS; b++) {
                const path = bucketPaths[b];
                if (!path) continue;
                const alpha = (b + 0.5) / RENDER_OPACITY_BUCKETS;
                ctx.fillStyle = `rgba(${particleColor}, ${alpha.toFixed(3)})`;
                ctx.fill(path);
            }
        }

        function initParticles() {
            const cols = 90; const rows = 90;
            const spacing = logicalSize / cols;
            const center = logicalSize / 2;
            const radius = 135;

            for (let i = 0; i < cols; i++) {
                for (let j = 0; j < rows; j++) {
                    let x = i * spacing + (spacing / 2);
                    let y = j * spacing + (spacing / 2);
                    
                    if (Math.sqrt(Math.pow(x - center, 2) + Math.pow(y - center, 2)) < radius) {
                        particles.push(new Particle(x, y));
                    }
                }
            }
            assignGlobeCoordinates();
        }

        function assignGlobeCoordinates() {
            const n = particles.length;
            const goldenAngle = Math.PI * (3 - Math.sqrt(5));

            for (let i = 0; i < n; i++) {
                const y = 1 - (i / (n - 1)) * 2;
                const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
                const theta = goldenAngle * i;

                particles[i].sx = Math.cos(theta) * radiusAtY;
                particles[i].sy = y;
                particles[i].sz = Math.sin(theta) * radiusAtY;
                particles[i].isLand = isLandAtSphere(particles[i].sx, particles[i].sy, particles[i].sz);
            }
        }

        // --- TARGET GENERATOR ---
        function getShapeTargets(shapeName) {
            const offCanvas = document.createElement('canvas');
            offCanvas.width = logicalSize; 
            offCanvas.height = logicalSize;
            const oCtx = offCanvas.getContext('2d');
            oCtx.fillStyle = 'white';

            if (shapeName === 'wifi') {
                oCtx.save();
                oCtx.translate(logicalSize / 2, logicalSize / 2 + 15);
                oCtx.strokeStyle = 'white';
                oCtx.lineWidth = 18;
                oCtx.lineCap = 'round';
                
                oCtx.beginPath(); oCtx.arc(0, 30, 12, 0, Math.PI*2); oCtx.fill();
                oCtx.beginPath(); oCtx.arc(0, 30, 48, -Math.PI*0.8, -Math.PI*0.2); oCtx.stroke();
                oCtx.beginPath(); oCtx.arc(0, 30, 92, -Math.PI*0.8, -Math.PI*0.2); oCtx.stroke();
                oCtx.restore();
            }
            else if (shapeName === 'logo') {
                oCtx.save();
                oCtx.translate(-40, 2); 
                oCtx.beginPath();
                oCtx.moveTo(210, 80);
                oCtx.lineTo(290, 140);
                oCtx.lineTo(270, 140);
                oCtx.lineTo(270, 240);
                oCtx.lineTo(150, 240);
                oCtx.lineTo(150, 140);
                oCtx.lineTo(130, 140);
                oCtx.closePath();
                oCtx.fill();
                oCtx.globalCompositeOperation = 'destination-out';
                oCtx.beginPath(); oCtx.roundRect(190, 150, 40, 40, 8); oCtx.fill();
                oCtx.beginPath(); oCtx.arc(110, 245, 95, 0, Math.PI*2); oCtx.fill();
                oCtx.globalCompositeOperation = 'source-over';
                oCtx.strokeStyle = 'white';
                oCtx.lineWidth = 18;
                oCtx.lineCap = 'round';
                oCtx.beginPath(); oCtx.arc(115, 245, 75, -Math.PI/2 - 0.2, 0); oCtx.stroke();
                oCtx.beginPath(); oCtx.arc(115, 245, 40, -Math.PI/2 - 0.2, 0); oCtx.stroke();
                oCtx.beginPath(); oCtx.arc(115, 245, 10, 0, Math.PI*2); oCtx.fill();
                oCtx.restore();
            }

            const imgData = oCtx.getImageData(0, 0, logicalSize, logicalSize).data;
            const targets = [];
            
            const SHAPE_SAMPLE_STEP = 3; // was 8 — finer sampling = far more detail, still well under the particle pool size
            for (let y = 0; y < logicalSize; y += SHAPE_SAMPLE_STEP) {
                for (let x = 0; x < logicalSize; x += SHAPE_SAMPLE_STEP) {
                    if (imgData[(y * logicalSize + x) * 4 + 3] > 128) {
                        targets.push({x, y});
                    }
                }
            }
            return targets.sort(() => Math.random() - 0.5);
        }

        // --- SEQUENCE CONTROLLER & GLOBALS ---
        let currentRenderState = 'globe'; 
        let currentAnimScale = 1;
        let targetAnimScale = 1;
        let animScaleSpeed = 0.1;

        function setShape(shapeName) {
            const targets = getShapeTargets(shapeName);
            for (let i = 0; i < particles.length; i++) {
                particles[i].opacityOverride = null; 
                if (i < targets.length) {
                    particles[i].tx = targets[i].x;
                    particles[i].ty = targets[i].y;
                    particles[i].active = true;
                } else {
                    particles[i].tx = logicalSize / 2;
                    particles[i].ty = logicalSize / 2;
                    particles[i].active = false;
                }
            }
        }

        const sequenceTimeline = [
            {
                id: 'globe',
                text: "Your journey starts from here",
                duration: GLOBE_DURATION,
                action: () => {
                    currentRenderState = 'globe';
                    targetAnimScale = 1;
                    animScaleSpeed = 0.1;
                    globeAngle = 0;
                    globeRotationStart = performance.now();
                    globeFormationStart = performance.now();
                    chipsData.forEach(c => { 
                        c.active = false; 
                        c.currentAngle = c.baseAngle; 
                    });
                }
            },
            {
                id: 'wifi',
                text: "Establishing network...",
                duration: 2500,
                action: () => {
                    currentRenderState = 'shape';
                    setShape('wifi');
                    targetAnimScale = 1;
                }
            },
            {
                id: 'chips_pop',
                text: "Discovering devices...",
                duration: 4000,
                action: () => {
                    chipsData.forEach((chip, i) => {
                        stepTimeouts.push(setTimeout(() => { chip.active = true; }, i * 350));
                    });
                }
            },
            {
                id: 'chips_shrink_and_wifi_shrink',
                text: "Synchronizing ecosystem...",
                duration: 1500, 
                action: () => {
                    // Start cinematic swirling shrink
                    chipsData.forEach(chip => chip.active = false);
                    
                    // Simultaneously shrink the WiFi symbol down
                    targetAnimScale = 0.01;
                    animScaleSpeed = 0.06;
                }
            },
            {
                id: 'logo_bump',
                text: "AADAconnect Ecosystem",
                duration: 5000,
                action: () => {
                    // Morph targets to logo instantly while it's still tiny
                    setShape('logo');
                    
                    // Pop out with a bumping effect
                    animScaleSpeed = 0.25; 
                    targetAnimScale = 1.15; // Overshoot for the bump
                    
                    // Settle back beautifully to original size
                    stepTimeouts.push(setTimeout(() => {
                        animScaleSpeed = 0.15;
                        targetAnimScale = 1.0;
                    }, 250));
                }
            }
        ];

        let currentStep = 0;
        let sequenceTimeout;
        let stepTimeouts = [];

        function triggerNextSequence() {
            clearTimeout(sequenceTimeout);
            stepTimeouts.forEach(t => clearTimeout(t));
            stepTimeouts = [];

            const step = sequenceTimeline[currentStep];

            statusText.style.opacity = 0;
            setTimeout(() => {
                statusText.innerText = step.text;
                statusText.style.opacity = 1;
            }, 300);

            step.action();

            sequenceTimeout = setTimeout(() => {
                currentStep = (currentStep + 1) % sequenceTimeline.length;
                triggerNextSequence();
            }, step.duration);
        }

        function updateGlobeTargets() {
            const elapsed = performance.now() - globeRotationStart;
            globeAngle = (elapsed / GLOBE_DURATION) * Math.PI * 2; // one full revolution across the step
            const effectiveAngle = globeAngle + GLOBE_START_LON_OFFSET;
            const cosA = Math.cos(effectiveAngle);
            const sinA = Math.sin(effectiveAngle);
            const center = logicalSize / 2;

            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                const rx = p.sx * cosA + p.sz * sinA;
                const rz = p.sx * sinA - p.sz * cosA;

                // Perspective bulge: near-side points push outward, far-side points pull inward toward center
                const perspectiveScale = 1 + GLOBE_PERSPECTIVE * rz;

                p.rz = rz;
                p.tx = center + rx * globeRadius * perspectiveScale;
                p.ty = center - p.sy * globeRadius * perspectiveScale;

                p.active = true;
                if (rz > 0) {
                    p.opacityOverride = p.isLand ? (0.3 + 0.6 * rz) : (0.03 + 0.05 * rz);
                } else {
                    // Far hemisphere stays clearly visible (dimmer, not near-invisible) so continents don't seem to vanish mid-rotation
                    const farFade = Math.max(0, 1 + rz); // 1 at the terminator, 0 at the far pole
                    p.opacityOverride = p.isLand ? (0.09 + 0.1 * farFade) : (0.015 * farFade);
                }
            }
        }

        // --- RENDER LOOP ---
        function draw() {
            ctx.clearRect(0, 0, logicalSize, logicalSize);
            timeOffset += 0.015;

            // Handle Global Canvas Bump Scale
            currentAnimScale += (targetAnimScale - currentAnimScale) * animScaleSpeed;

            if (currentRenderState === 'globe') {
                updateGlobeTargets();
            }

            // Ambient floating particles fade in/out with the globe phase
            const ambientTarget = currentRenderState === 'globe' ? 1 : 0;
            ambientVisibility += (ambientTarget - ambientVisibility) * 0.06;

            if (ambientVisibility > 0.01) {
                const cx = logicalSize / 2;
                const cy = logicalSize / 2;
                // Sized to actually contain the perspective bulge (near-side particles can push ~5% past globeRadius)
                const r = globeRadius * currentAnimScale * 1.05;

                ctx.beginPath();
                ctx.strokeStyle = `rgba(${particleColor}, ${0.16 * ambientVisibility})`;
                ctx.lineWidth = 1;
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.stroke();

                ambientParticles.forEach(ap => {
                    ap.angle += ap.speed;
                    const x = cx + Math.cos(ap.angle) * ap.radius;
                    const y = cy + ap.vOffset * ap.radius * 0.55 + Math.sin(ap.angle * 0.7 + ap.twinklePhase) * 6;
                    const twinkle = 0.6 + 0.4 * Math.sin(timeOffset * 2 + ap.twinklePhase);

                    ctx.beginPath();
                    ctx.fillStyle = `rgba(${particleColor}, ${ap.opacityBase * twinkle * ambientVisibility})`;
                    ctx.arc(x, y, ap.size, 0, Math.PI * 2);
                    ctx.fill();
                });
            }

            // Draw DOM Chips with Cinematic Paths
            chipsData.forEach(chip => {
                let targetDist = chip.active ? 130 : 0;
                let targetScale = chip.active ? 1 : 0;
                
                chip.dist += (targetDist - chip.dist) * (chip.active ? 0.08 : 0.05);
                chip.scale += (targetScale - chip.scale) * (chip.active ? 0.08 : 0.07);

                // Apply dynamic cinematic pathing
                if (chip.active) {
                    // Lock them into place smoothly
                    chip.currentAngle += (chip.baseAngle - chip.currentAngle) * 0.1;
                } else if (chip.scale > 0.01) {
                    // Swirl them inwards like a vortex/sucked in
                    chip.currentAngle -= 0.06;
                }

                if (chip.scale > 0.01) {let pxX = Math.cos(chip.currentAngle) * chip.dist;
                    let pxY = Math.sin(chip.currentAngle) * chip.dist;

                    if (chip.el) {
                        let percentX = 50 + (pxX / logicalSize) * 100;
                        let percentY = 50 + (pxY / logicalSize) * 100;
                        let offsetY = (15 / logicalSize) * 100; 
                        
                        chip.el.style.left = `${percentX}%`;
                        chip.el.style.top = `${percentY + offsetY}%`;
                        chip.el.style.transform = `translate(-50%, -50%) scale(${chip.scale})`;
                        chip.el.style.opacity = chip.scale;
                    }
                } else if (chip.el && chip.el.style.opacity !== '0') {
                    chip.el.style.opacity = 0;
                }
            });

            // Render morphing particles (pass currentAnimScale for shrinking/bumping)
            particles.forEach(p => p.update());
            renderParticles(currentAnimScale);
            
            rafId = running ? requestAnimationFrame(draw) : null;
        }


        initChips();
        initParticles();

        return {
            start() {
                if (running) return;
                running = true;
                syncParticleColorFromTheme();
                rafId = requestAnimationFrame(draw);
                triggerNextSequence();
            },
            stop() {
                running = false;
                if (rafId) cancelAnimationFrame(rafId);
                rafId = null;
                clearTimeout(sequenceTimeout);
                stepTimeouts.forEach(t => clearTimeout(t));
                stepTimeouts = [];
            },
            next() {
                currentStep = (currentStep + 1) % sequenceTimeline.length;
                triggerNextSequence();
            },
            syncTheme: syncParticleColorFromTheme,
        };
}
