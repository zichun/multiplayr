/**
 * locallib.ts
 *
 * bundle for multiplayr libraries (local debug)
 *
 */

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { createRoot } from 'react-dom/client';

(window as any).React = React;
(window as any).ReactDOM = ReactDOM;
(window as any).ReactDOMClient = { createRoot };

import MultiplayR from '../lib/multiplayr';
import LocalClientTransport from '../lib/local.transport';
import * as messages from '../../common/messages';
import * as utils from '../../common/utils';
import { DebuggerUI } from './debugger.ui';

import '../css/local.scss';
import '../css/multiplayr.scss';
import '../css/mp-components.scss';
import '../../rules/fontawesome';

export { MultiplayR, LocalClientTransport, messages, utils, DebuggerUI };
