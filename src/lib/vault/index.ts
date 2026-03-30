export {
  deriveKey,
  encrypt,
  decrypt,
  generateSalt,
  generateIv,
  VERIFICATION_PLAINTEXT,
} from './vault-encryption-service';

export {
  isVaultInitialized,
  setupVault,
  unlockVault,
  lockVault,
  isVaultUnlocked,
  getDerivedKey,
} from './vault-unlock-service';

export {
  validateBinding,
  matchesDomainPattern,
  type BindingValidationContext,
} from './binding-validation-service';

export {
  addSecret,
  updateSecretValue,
  deleteSecret,
  listSecrets,
  decryptSecret,
  createBinding,
  revokeBinding,
  listBindingsForSecret,
  listActiveBindings,
  resolveBinding,
} from './vault-management-service';
