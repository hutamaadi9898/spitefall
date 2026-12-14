type Mark = readonly [metal:string, etching:string]
const marks:Record<string,Mark>={
  recoil_blunderbuss:[
    'M4 15L21 5V24L4 19ZM12 14L18 10V19L12 17ZM4 21L10 23L8 29H4Z',
    'M24 11L28 7M25 15H30M24 19L28 23'
  ],
  magnetic_rim:[
    'M4 11H11V18A5 5 0 0 0 21 18V11H28V18A12 12 0 0 1 4 18ZM4 4H11V9H4ZM21 4H28V9H21Z',
    'M17 5L14 10H18L15 15'
  ],
  slime_cushion:[
    'M3 22Q5 18 9 19Q15 22 19 19C25 16 30 21 29 24Q26 28 15 28Q4 28 3 22ZM8 22L11 23L10 25L7 24ZM19 5C19 5 14 10 14 13A5 5 0 0 0 24 13C24 10 19 5 19 5ZM18 12L21 14L19 16L17 14Z',
    'M4 15H9M6 9L9 12M26 9L28 6'
  ],
  gyro_flywheel:[
    'M16 3A13 13 0 1 0 16 29A13 13 0 1 0 16 3ZM16 7A9 9 0 1 0 16 25A9 9 0 1 0 16 7ZM16 12L20 16L16 20L12 16Z',
    'M6 10L11 11M26 22L21 21M10 26L11 21M22 6L21 11M3 16H9M23 16H29'
  ],
  anchor_piton:[
    'M22 3L29 10L24 15L17 8ZM22 7L20 9L23 12L25 10ZM16 10L22 16L4 28L10 17Z',
    'M25 15Q32 25 22 28Q17 29 16 24M11 11L7 7M6 13H3M14 7V3'
  ],
  feather_core:[
    'M28 3L26 13L19 16L25 16L19 23L11 23L7 20L8 12L14 6L14 12L17 5ZM11 19L13 21L23 9Z',
    'M4 28L13 18M17 27H24'
  ],
  anvil_pendulum:[
    'M3 6H29L27 12L19 16H13L5 12ZM12 17H20L23 20H9ZM6 22H26V26H6ZM13 8V11H19V8Z',
    'M16 2V5M3 29H29'
  ],
  spring_overclock:[
    'M4 3H19V7H4ZM4 25H19V29H4ZM26 3L17 16H22L19 28L30 13H25Z',
    'M9 7L5 11L15 13L5 17L15 20L8 25'
  ],
  glass_wings:[
    'M2 4L13 9L14 23L8 19L5 13ZM6 9L9 16L11 17L10 11ZM30 4L19 9L18 23L24 19L27 13ZM26 9L23 16L21 17L22 11ZM16 17L19 25L16 29L13 25Z',
    'M16 4V11M3 19L9 24M29 19L23 24'
  ],
  spite_capacitor:[
    'M7 5H25V27H7ZM10 9H22V23H10ZM15 10L12 17H16L15 22L21 14H17L19 10Z',
    'M12 3V6M20 3V6M12 26V29M20 26V29M4 12V20M28 12V20'
  ],
  ice_cleats:[
    'M5 4H14V12L24 15L28 19H5ZM9 7H12V11H9ZM5 21H28L25 28L22 23L16 29L13 23L8 28Z',
    'M22 3V11M18 7H26M19 4L25 10M25 4L19 10'
  ],
  balloon_tether:[
    'M16 2C3 2 3 15 12 21H20C29 15 29 2 16 2ZM15 5C9 6 8 13 14 18C12 13 12 9 15 5ZM17 5C23 6 24 13 18 18C20 13 20 9 17 5ZM12 25H20L18 30H14Z',
    'M12 20L14 25M20 20L18 25'
  ],
  battering_ram:[
    'M3 10H17V22H3ZM6 14H14V18H6ZM19 7H24L28 11V21L24 25H19ZM22 11V21L25 19V13Z',
    'M7 4L11 8M7 28L11 24M28 5L30 3M28 27L30 29'
  ],
  chrono_pendulum:[
    'M11 2H21V6H11ZM16 12A9 9 0 1 1 16 30A9 9 0 1 1 16 12ZM16 16A5 5 0 1 1 16 26A5 5 0 1 1 16 16Z',
    'M16 7V12M16 18V21L19 22M5 8L3 14M27 8L29 14'
  ],
  suction_plunger:[
    'M13 4H19V18H13ZM9 17H23L28 24H4ZM2 26H30V29H2ZM15 7H17V13H15Z',
    'M5 14V7M2 10L5 7L8 10M27 14V7M24 10L27 7L30 10'
  ],
  tesla_coil:[
    'M16 2A5 5 0 1 1 16 12A5 5 0 1 1 16 2ZM14 5H17V8H14ZM7 25H25V29H7Z',
    'M16 12V25M10 15H22M10 19H22M10 23H22M7 5L3 10H7L3 16M25 5L29 10H25L29 16'
  ],
  greed_magnet:[
    'M3 9H9V18A7 7 0 0 0 23 18V9H29V18A13 13 0 0 1 3 18ZM16 2L22 9L16 19L10 9ZM16 6L14 10L16 13L18 10Z',
    'M4 5H8M24 5H28'
  ],
  nitro_vent:[
    'M10 3H22V13L26 18H6L10 13ZM13 6H19V10H13ZM10 20H22L16 30ZM5 20H8L9 27ZM24 20H27L23 27Z',
    'M6 6V11M26 6V11'
  ],
  rubber_hull:[
    'M3 8L9 3H23L29 8V22L24 28H8L3 22ZM7 10V20L11 24H21L25 20V10L21 7H11ZM16 11L21 16L16 21L11 16Z',
    'M4 15H8M24 15H28M16 4V7M16 24V28'
  ],
  obsidian_shell:[
    'M16 2L28 8L26 21L16 30L6 21L4 8ZM16 6L8 10L13 12ZM18 7L19 14L24 10ZM9 13L11 20L15 24L13 15ZM18 17L18 25L23 19L24 13Z',
    ''
  ],
  hookshot_spool:[
    'M11 13A8 8 0 1 0 11 29A8 8 0 1 0 11 13ZM11 17A4 4 0 1 0 11 25A4 4 0 1 0 11 17ZM17 6L29 3L26 15L23 10L20 9Z',
    'M11 21L24 8M18 24Q23 29 27 23L28 19'
  ],
  helium_bell:[
    'M6 19Q8 9 16 9Q24 9 26 19L29 24H3ZM11 19H14L15 13Q12 14 11 19ZM12 26H20L18 30H14Z',
    'M16 9V2M12 6L16 2L20 6M5 7V14M27 7V14'
  ],
  sawblade_skirt:[
    'M16 2L20 7L27 5L26 12L31 16L25 20L27 27L20 25L16 31L12 25L5 27L6 20L1 16L7 12L5 5L12 7ZM16 9A7 7 0 1 1 16 23A7 7 0 1 1 16 9ZM14 14H18V18H14Z',
    ''
  ],
  cursed_crown:[
    'M3 7L11 13L16 3L21 13L29 7L26 23H6ZM16 12L13 17L16 21L19 17ZM6 25H26V29H6Z',
    'M5 3L8 5M27 3L24 5'
  ]
}

const namespace = 'http://www.w3.org/2000/svg'
export function relicIcon(id:string):SVGSVGElement {
  const svg=document.createElementNS(namespace,'svg')
  svg.setAttribute('viewBox','0 0 32 32')
  svg.setAttribute('width','24')
  svg.setAttribute('height','24')
  svg.setAttribute('class','relic-icon')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('focusable','false')
  const [metal,etching]=marks[id] ?? ['M16 3L29 16L16 29L3 16ZM16 9L9 16L16 23L23 16Z','']
  const silhouette=document.createElementNS(namespace,'path')
  silhouette.setAttribute('fill','currentColor')
  silhouette.setAttribute('fill-rule','evenodd')
  silhouette.setAttribute('d',metal)
  svg.append(silhouette)
  if(etching) {
    const cut=document.createElementNS(namespace,'path')
    cut.setAttribute('d',etching)
    cut.setAttribute('fill','none')
    cut.setAttribute('stroke','currentColor')
    cut.setAttribute('stroke-width','2')
    cut.setAttribute('stroke-linecap','square')
    cut.setAttribute('stroke-linejoin','bevel')
    svg.append(cut)
  }
  return svg
}
