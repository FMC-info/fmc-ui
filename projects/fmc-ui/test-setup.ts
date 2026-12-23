// Setup dei test della libreria (`setupFiles` in angular.json): jsdom non ha showModal() e close()
// Percorso relativo: il setup si carica prima che valgano gli alias di tsconfig
import { stubNativeDialog } from './testing/src/native-dialog-stub';
import { stubPopover } from './testing/src/popover-stub';

stubNativeDialog();
// jsdom has no Popover API either
stubPopover();
