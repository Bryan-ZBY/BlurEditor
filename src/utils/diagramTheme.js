// Mermaid 在渲染时会基于十六进制颜色计算衍生色，不能直接传 CSS var()。
export function diagramTheme(styles) {
  const read = name => styles.getPropertyValue('--' + name).trim()
  const text = read('text-primary')
  const stroke = read('accent-line')
  return {
    darkMode: styles.colorScheme === 'dark',
    background: read('editor-bg'),
    primaryColor: read('brand-soft'),
    primaryTextColor: text,
    primaryBorderColor: stroke,
    secondaryColor: read('menu-bg'),
    secondaryTextColor: text,
    secondaryBorderColor: stroke,
    tertiaryColor: read('code-bg'),
    tertiaryTextColor: text,
    tertiaryBorderColor: stroke,
    textColor: text,
    lineColor: read('text-secondary'),
    edgeLabelBackground: read('editor-bg'),
    clusterBkg: read('side-bg'),
    clusterBorder: read('border-color-strong'),
    noteBkgColor: read('code-bg'),
    noteTextColor: text,
    noteBorderColor: stroke,
    fontFamily: read('font-family-ui'),
    fontSize: '14px'
  }
}
