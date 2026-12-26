import React, { useState } from 'react';
import Field from './ui/Field';
import Autocomplete from './Autocomplete';
import { applyGSTIN, findStateByCode, getGSTINError, STATES } from '../utils/gstin';

/** Name, address, GSTIN and state of a business. suggestions turns the name into a search. */
const PartyFields = ({ party, onChange, errors = {}, prefix = '', suggestions, onSuggestion, showAddress = true }) => {
  const [gstinLeft, setGstinLeft] = useState(false);
  const set = (field) => (e) => onChange({ ...party, [field]: e.target.value });
  const gstinError = party.gstin && (gstinLeft || party.gstin.length >= 15) ? getGSTINError(party.gstin) : '';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Field label="Business name" error={errors[`${prefix}name`]} className="sm:col-span-2" value={party.name} onChange={set('name')}>
        {suggestions && ((control) => (
          <Autocomplete
            {...control}
            value={party.name}
            onChange={(name) => onChange({ ...party, name })}
            options={suggestions}
            onSelect={onSuggestion}
            placeholder="Type to search saved customers"
          />
        ))}
      </Field>
      {showAddress && (
        <Field
          label="Address"
          as="textarea"
          rows={2}
          error={errors[`${prefix}address`]}
          className="sm:col-span-2"
          value={party.address}
          onChange={set('address')}
        />
      )}
      <Field
        label="GSTIN"
        hint={prefix === 'buyer.' ? 'Leave empty if unregistered' : 'Fills in the state for you'}
        error={errors[`${prefix}gstin`] || gstinError}
        inputClassName="font-mono uppercase"
        value={party.gstin}
        onChange={(e) => onChange(applyGSTIN(party, e.target.value))}
        onBlur={() => setGstinLeft(true)}
        autoComplete="off"
        spellCheck={false}
      />
      <Field
        label="State"
        as="select"
        error={errors[`${prefix}state`]}
        value={findStateByCode(party.stateCode)?.code || ''}
        onChange={(e) => {
          const state = findStateByCode(e.target.value);
          onChange({ ...party, state: state?.name || '', stateCode: state?.code || '' });
        }}
      >
        <option value="">Choose a state</option>
        {STATES.map(({ code, name }) => <option key={code} value={code}>{code} - {name}</option>)}
      </Field>
    </div>
  );
};

export default PartyFields;
