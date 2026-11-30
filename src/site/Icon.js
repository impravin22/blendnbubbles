import React from 'react';
import { ICON_NODES } from './iconNodes';

/**
 * One Lucide icon, always decorative: the text beside it carries the meaning.
 *
 * @param {{name: string, className: (string|undefined)}} props
 */
function Icon({ name, className }) {
  const nodes = ICON_NODES[name];
  if (!nodes) {
    throw new Error(`Unknown icon: ${name}`);
  }
  return (
    <svg
      className={className ? `ico ${className}` : 'ico'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {nodes.map(([tag, attributes], index) => React.createElement(tag, { key: index, ...attributes }))}
    </svg>
  );
}

export default Icon;
