'use client';

import { Tooltip } from 'react-tooltip';
import { useMediaQuery } from '@mantine/hooks';
export const ToolTip = () => {
  // a tap leaves the tooltip open on touch screens, on top of the buttons
  if (useMediaQuery('(hover: none)')) {
    return null;
  }

  return <Tooltip className="z-[200]" id="tooltip" />;
};
