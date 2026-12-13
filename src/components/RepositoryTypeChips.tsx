import { Chip, Tooltip } from "@mui/material"
import {
  SiApachegroovy,
  SiGo,
  SiKotlin,
  SiNodedotjs,
  SiOpenjdk,
  SiPython,
  SiRust,
  SiTypescript,
} from "@icons-pack/react-simple-icons"
import type { IconType } from "@icons-pack/react-simple-icons"

const repositoryTypeDetails: Record<
  string,
  { icon: IconType; color: string }
> = {
  Go: { icon: SiGo, color: "#00add8" },
  Groovy: { icon: SiApachegroovy, color: "#4298b8" },
  Java: { icon: SiOpenjdk, color: "#f89820" },
  Kotlin: { icon: SiKotlin, color: "#7f52ff" },
  Node: { icon: SiNodedotjs, color: "#5fa04e" },
  Python: { icon: SiPython, color: "#3776ab" },
  Rust: { icon: SiRust, color: "#dea584" },
  TypeScript: { icon: SiTypescript, color: "#3178c6" },
}

type RepositoryTypeChipsProps = {
  types: string[]
  compact?: boolean
}

export default function RepositoryTypeChips({
  types,
  compact = false,
}: RepositoryTypeChipsProps) {
  return (
    <>
      {types.map((type) => {
        const details = repositoryTypeDetails[type]
        const icon = details?.icon
        const Icon = icon

        const chip = (
          <Chip
            key={type}
            size="small"
            label={compact ? undefined : type}
            icon={
              Icon ? (
                <Icon
                  aria-hidden
                  color={details.color}
                  width={compact ? 12 : 14}
                  height={compact ? 12 : 14}
                />
              ) : undefined
            }
            variant="outlined"
            aria-label={type}
            sx={{
              height: compact ? 18 : 20,
              minWidth: compact ? 18 : undefined,
              px: compact ? 0 : undefined,
              "& .MuiChip-label": compact ? { px: 0 } : undefined,
              "& .MuiChip-icon": compact ? { m: 0 } : undefined,
            }}
          />
        )

        return compact ? (
          <Tooltip key={type} title={type}>
            {chip}
          </Tooltip>
        ) : (
          chip
        )
      })}
    </>
  )
}
