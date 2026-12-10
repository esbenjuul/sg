import "./usercard.css";
import { UserDetails } from "../../models/user/types.ts";
import { Avatar } from "../avatar/avatar.tsx";
import { PhoneIcon } from "../icons/PhoneIcon.tsx";
import { MailIcon } from "../icons/MailIcon.tsx";
import { Button } from "../button/button.tsx";
import { Tag } from "../tag/Tag.tsx";
import { BanknoteIcon, BinIcon, UsersIcon } from "../icons/index.ts";
import type { UserTeamSummary } from "../../models/team/types.ts";
import { kr } from "../../utils/teamEconomics.ts";

export interface UserCardProps {
  user: UserDetails;
  /** Teams the user is an instructor on. Omitted = none. */
  teams?: UserTeamSummary;
  /** Income above this (DKK) is flagged. Omitted = never flagged. */
  taxLimit?: number;
  onEdit: (userId: UserDetails["_id"]) => void;
  onDelete: (userId: UserDetails["_id"]) => void;
}

const NO_TEAMS: UserTeamSummary = {
  active: 0,
  total: 0,
  activeNames: [],
  income: 0,
  missingWeeks: 0,
};

/** "hold" is the same in singular and plural. */
export function teamCountLabel({ active, total }: UserTeamSummary): string {
  if (total === 0) return "Ingen hold";
  if (active === total) return `${active} aktive hold`;
  return `${active} aktive hold – ${total} total`;
}

export function UserCard(
  { user, teams = NO_TEAMS, taxLimit, onEdit, onDelete }: UserCardProps,
) {
  const { name, email, mobile, role } = user;
  const overTaxLimit = taxLimit !== undefined && teams.income > taxLimit;
  return (
    <article class="user-card">
      <header>
        <Avatar name={name} manchet={role} />
      </header>
      <div class="user-info">
        <div class="detail">
          <PhoneIcon />
          <span>{mobile}</span>
        </div>
        <div class="detail">
          <MailIcon />
          <span>{email}</span>
        </div>
      </div>
      <hr />
      <div class="detail">
        <UsersIcon />
        <span>{teamCountLabel(teams)}</span>
      </div>
      {teams.active > 0 && (
        <div
          class={overTaxLimit ? "detail detail-warning" : "detail"}
          title={overTaxLimit
            ? `Over skattegrænsen på ${kr.format(taxLimit!)} kr.`
            : undefined}
        >
          <BanknoteIcon />
          <span>
            Løn: {kr.format(teams.income)} kr.
            {teams.missingWeeks > 0 &&
              ` (+ ${teams.missingWeeks} hold uden uger)`}
          </span>
          {overTaxLimit && <Tag tone="warning">Over skattegrænse</Tag>}
        </div>
      )}
      {teams.activeNames.length > 0 && (
        <div class="tag-row">
          {teams.activeNames.map((teamName) => (
            <Tag key={teamName}>{teamName}</Tag>
          ))}
        </div>
      )}
      <hr />
      <footer>
        <Button buttonType="secondary" onClick={() => onEdit(user._id)}>
          Rediger
        </Button>
        <Button buttonType="danger" onClick={() => onDelete(user._id)}>
          <BinIcon />
        </Button>
      </footer>
    </article>
  );
}
