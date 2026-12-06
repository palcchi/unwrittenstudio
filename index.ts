// On native, install a SQLite-backed localStorage before importing App so the
// existing versioned persistence layer remains cross-platform. On web this is
// a no-op and the browser's localStorage stays in use.
import 'expo-sqlite/localStorage/install';
import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
